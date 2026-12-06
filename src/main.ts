import './style.css';
import { App } from './app/App.ts';

const debug = new URLSearchParams(location.search).has('debug');
void new App(debug).start();
