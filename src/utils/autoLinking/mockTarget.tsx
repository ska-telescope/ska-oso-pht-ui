import Target from '../types/target';
import { VELOCITY_DEFINITION } from '../constants';

export const mockTarget: Target = {
  kind: 0,
  decStr: '-00:49:23.700',
  id: '1',
  name: 'm2',
  b: 0,
  l: 0,
  raStr: '21:33:27.0200',
  redshift: '',
  vel: '-3.6',
  velType: 0,
  velUnit: 0,
  velocityDefinition: VELOCITY_DEFINITION.RADIO
};
