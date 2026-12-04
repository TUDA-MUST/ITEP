import preview from '../../../../../.storybook/preview';
import { KPIComponent } from './kpi.component';

const meta = preview.meta({
  title: 'Sidebar/KPI',
  component: KPIComponent,
  argTypes: {
    hoveredKpi: { action: 'hoveredKpi' },
  },
  parameters: {
    layout: 'centered',
  },
});

export const WithKPIs = meta.story({
  args: {
    kpis: {
      numElements: 64,
      az: {
        leftHPBWCrossing: -3.2,
        rightHPBWCrossing: 3.2,
        leftZeroCrossing: -6.5,
        rightZeroCrossing: 6.5,
        hpbw: 6.4,
        fnbw: 13.0,
        sll: 0.21,
        slr: -13.5,
        maxl: 1.0,
      },
      el: {
        leftHPBWCrossing: -3.2,
        rightHPBWCrossing: 3.2,
        leftZeroCrossing: -6.5,
        rightZeroCrossing: 6.5,
        hpbw: 6.4,
        fnbw: 13.0,
        sll: 0.21,
        slr: -13.5,
        maxl: 1.0,
      },
    },
  },
});

export const Empty = meta.story({
  args: {
    kpis: undefined,
  },
});
