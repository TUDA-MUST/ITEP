import preview from '../../../../../.storybook/preview';
import { moduleMetadata } from '@storybook/angular-vite';
import { BeamformingComponent } from './beamforming.component';
import * as componentMetadata from './beamforming.component.metadata';

const meta = preview.meta({
  title: 'Sidebar/Beamforming',
  component: BeamformingComponent,
  decorators: [moduleMetadata(componentMetadata.moduleMetaData)],
  globals: {
    viewport: { value: 'sidebar' },
  },
  parameters: {
    layout: 'centered',
  },
});

export const Default = meta.story();
