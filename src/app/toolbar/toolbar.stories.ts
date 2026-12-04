import preview from '../../../.storybook/preview';
import { ToolbarComponent } from './toolbar.component';

const meta = preview.meta({
  title: 'Toolbar',
  component: ToolbarComponent,
  parameters: {
    layout: 'fullscreen',
  },
});

export const Default = meta.story();
