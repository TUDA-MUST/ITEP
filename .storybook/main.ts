import { defineMain } from '@storybook/angular-vite/node';
export default defineMain({
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: ['@storybook/addon-links', '@storybook/addon-docs'],
  framework: {
    name: '@storybook/angular-vite',
    options: {},
  },
  docs: {},
  staticDirs: ['../src/'],
});
