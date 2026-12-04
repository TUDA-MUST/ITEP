import preview from '../../../../../.storybook/preview';
import { applicationConfig } from '@storybook/angular-vite';
import { provideRouter } from '@angular/router';
import { CitationComponent } from './citation.component';

const meta = preview.meta({
  title: 'Sidebar/Citation',
  component: CitationComponent,
  decorators: [
    applicationConfig({
      providers: [provideRouter([])],
    }),
  ],
  parameters: {
    layout: 'centered',
  },
});

export const Academic = meta.story({
  args: {
    citation: {
      kind: 'Academic',
      title:
        'Air-coupled 40-KHZ ultrasonic 2D-phased array based on a 3D-printed waveguide structure',
      authors: 'A. Jäger et. al.',
      year: 2017,
      url: 'https://doi.org/10.1109/ULTSYM.2017.8091892',
      urlTitle: 'ULTSYM.2017.8091892',
    },
    citationIndex: 0,
  },
});

export const Industrial = meta.story({
  args: {
    citation: {
      kind: 'Industrial',
      title: 'Example Industrial Array',
      authors: 'Company XYZ',
      year: 2023,
      url: 'https://example.com',
      urlTitle: 'example.com',
    },
    citationIndex: 1,
  },
});

export const Empty = meta.story({
  args: {
    citation: null,
    citationIndex: 0,
  },
});
