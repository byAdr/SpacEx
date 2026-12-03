import './features/exploration/view.css';
import { mount } from './features/exploration/index.js';
import { createCamp } from './features/camp/campPreview.js';

const root = document.querySelector('[data-exploration]');
const link = document.createElement('a');
link.href = '#/camp';
link.textContent = 'Explorer le Namib';
link.className = 'camp-button camp-entry';
root.querySelector('.carousel').append(link);

// Le camp n'est proposé que lorsque la Terre est devant le hublot.
const destination = root.querySelector('[data-destination]');
new MutationObserver(() => { link.hidden = destination.textContent !== 'Terre'; })
  .observe(destination, { childList: true });

const camp = createCamp(root.parentElement);
let exploration;

function route() {
  if (location.hash === '#/camp') {
    exploration?.suspend();
    root.hidden = true;
    camp.show();
    return;
  }
  camp.hide();
  root.hidden = false;
  if (exploration) exploration.resume();
  else exploration = mount(root);
}

window.addEventListener('hashchange', route);
route();
