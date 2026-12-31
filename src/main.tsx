import './styles.css';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {startApp} from './app/controller';
import {App} from './ui/App';

const canvas = document.getElementById('world');
const ui = document.getElementById('ui');

if (ui) {
  createRoot(ui).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
if (canvas instanceof HTMLCanvasElement) void startApp(canvas);
