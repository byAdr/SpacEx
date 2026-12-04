import './features/exploration/view.css';
import '../packages/litha-loader/loader.css';
import { mount } from './features/exploration/index.js';
import { showLitha } from './features/litha-loader/index.js';

const content = document.querySelector('#content');
const exploration = content.querySelector('[data-exploration]');
const loading = showLitha(content);
mount(exploration);
await loading;
if (document.activeElement === document.body) exploration.querySelector('h1').focus({ preventScroll: true });
