import {
  Bell,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Info,
  Megaphone,
  PencilOff,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';

import type { BannerIconKey } from '@corpcal/shared';

const BANNER_ICON_COMPONENTS: Record<
  Exclude<BannerIconKey, 'none'>,
  LucideIcon
> = {
  info: Info,
  'calendar-days': CalendarDays,
  'circle-alert': CircleAlert,
  'triangle-alert': TriangleAlert,
  'pencil-off': PencilOff,
  'circle-check': CircleCheck,
  megaphone: Megaphone,
  bell: Bell,
};

export function getBannerIconComponent(icon: BannerIconKey): LucideIcon | null {
  if (icon === 'none') {
    return null;
  }
  return BANNER_ICON_COMPONENTS[icon];
}
