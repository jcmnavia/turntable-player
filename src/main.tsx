import './styles.css';
import {startApp} from './app/controller';

const canvas = document.getElementById('world');
if (canvas instanceof HTMLCanvasElement) void startApp(canvas);
