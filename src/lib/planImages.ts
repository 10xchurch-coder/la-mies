// Las fotos de cada plan de lectura (para la lista de planes y la tarjeta del plan elegido).
import type { ImageSourcePropType } from 'react-native';
import type { PlanId } from './biblePlan';

const NEW = require('../../assets/planes/new180.jpg');
export const PLAN_IMAGES: Record<PlanId, ImageSourcePropType> = {
  new30: NEW,
  new90: NEW,
  new180: NEW,
  bible: require('../../assets/planes/bible.jpg'),
  psalms: require('../../assets/planes/psalms.jpg'),
  bible_psalm: require('../../assets/planes/bible_psalm.jpg'),
  bible_proverb: require('../../assets/planes/bible_proverb.jpg'),
  chrono: require('../../assets/planes/chrono.jpg'),
  nt: require('../../assets/planes/nt.jpg'),
  ot: require('../../assets/planes/ot.jpg'),
};
