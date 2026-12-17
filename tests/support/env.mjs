// Import first in every test file, then import the game's modules with a dynamic import(): this registers the module
// hooks (hooks.mjs: the game's .js files load as modules, and lamp-game.js is the in-memory stub) and puts a fake
// page in place (fake-dom.mjs).
import { register } from 'node:module';
import { installDom } from './fake-dom.mjs';

register('./hooks.mjs', import.meta.url);
installDom();
