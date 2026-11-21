import { mount } from './app.mjs';
import { prepareOffline } from './runtime/offline.mjs';

const view = mount();
document.querySelector('#app').append(view.element);
const state = document.querySelector('#offline');
try {
  await prepareOffline();
  state.textContent = 'Available offline on this device.';
} catch (error) {
  state.textContent = error.message || 'Offline installation is unavailable.';
}
