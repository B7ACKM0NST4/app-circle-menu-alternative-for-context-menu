import type { i18n } from 'i18next';
import { createI18n } from '../i18n.ts';

// Tests laufen immer auf Deutsch, damit die Beschriftungen stabil bleiben.
export function createTestI18n(): Promise<i18n> {
  return Promise.resolve(createI18n('de'));
}
