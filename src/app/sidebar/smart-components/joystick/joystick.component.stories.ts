import preview from '../../../../../.storybook/preview';
import { JoystickComponent } from './joystick.component';

const meta = preview.meta({
  title: 'Controls/Joystick',
  component: JoystickComponent,
  argTypes: {
    position: { action: 'position' }, // 👈 Aktiviert das Actions-Panel
  },
  parameters: {
    layout: 'centered',
  },
});

export const Enabled = meta.story({
  args: {
    disabled: false,
    positionInput: { az: 0, el: 0 },
  },
});

export const Disabled = meta.story({
  args: {
    disabled: true,
    positionInput: { az: 0, el: 0 },
  },
});
