import preview from '../../../../../.storybook/preview';
import { applicationConfig } from '@storybook/angular-vite';
import { provideRouter } from '@angular/router';
import { LibraryComponent } from './library.component';
import { presets } from 'src/app/presets';

const meta = preview.meta({
  title: 'Sidebar/Library',
  component: LibraryComponent,
  decorators: [
    applicationConfig({
      providers: [provideRouter([])],
    }),
  ],
  globals: {
    viewport: { value: 'sidebar' },
  },
  parameters: {
    layout: 'centered',
  },
});

export const WithPresets = meta.story({
  args: {
    presets,
  },
});

export const Empty = meta.story({
  args: {
    presets: [],
  },
});
