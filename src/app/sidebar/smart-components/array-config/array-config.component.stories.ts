import preview from '../../../../../.storybook/preview';
import { moduleMetadata } from '@storybook/angular-vite';
import { ArrayConfigComponent } from './array-config.component';
import * as componentMetadata from './array-config.component.metadata';

const meta = preview.meta({
  title: 'Sidebar/Array Config',
  component: ArrayConfigComponent,
  decorators: [moduleMetadata(componentMetadata.moduleMetaData)],
  globals: {
    viewport: { value: 'sidebar' },
  },
  parameters: {
    layout: 'centered',
  },
});

export const Default = meta.story();
