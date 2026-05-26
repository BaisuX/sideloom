import type { FoenicDashboardSettings } from './types';

export const DEFAULT_SETTINGS: FoenicDashboardSettings = {
  autoArchive: {
    enabled: false,
    time: '23:59',
  },
  gateway: {
    enabled: false,
    baseUrl: '',
    apiToken: '',
    pushMode: 'quick-push',
  },
};