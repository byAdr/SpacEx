// Copie les fichiers statiques de public/ dans dist/ sans aucun fichier PHP :
// Vercel les servirait bruts (téléchargement) au lieu de les exécuter.
import { cpSync, readdirSync, rmSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';

rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', {
  recursive: true,
  filter: (source) => !source.endsWith('.php') && !source.includes('.vite'),
});

// Un dossier vide (ex. dist/lune) masquerait la réécriture vers api/index.php.
const prune = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) prune(join(dir, entry.name));
  }
  if (dir !== 'dist' && readdirSync(dir).length === 0) rmdirSync(dir);
};
prune('dist');
