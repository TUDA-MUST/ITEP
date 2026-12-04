import { definePreview } from '@storybook/angular-vite';
import addonLinks from '@storybook/addon-links';
import addonDocs from '@storybook/addon-docs';

export default definePreview({
  parameters: {
    viewport: {
      options: {
        sidebar: {
          name: 'Sidebar',
          styles: { width: '300px', height: '450px' },
        },
      },
    },
  },
  initialGlobals: {
    backgrounds: { value: 'dark' },
    viewport: { value: 'sidebar' },
  },
  addons: [addonLinks(), addonDocs()],
});
