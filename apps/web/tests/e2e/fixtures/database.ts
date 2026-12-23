import { createNotebook } from '../../../src/app/create-notebook';

declare global {
  interface Window {
    createTestNotebook: typeof createNotebook;
  }
}

window.createTestNotebook = createNotebook;
