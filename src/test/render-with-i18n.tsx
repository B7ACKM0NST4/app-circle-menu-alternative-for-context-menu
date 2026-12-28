import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createTestI18n } from './test-i18n.ts';

export async function renderWithI18n(element: ReactElement): Promise<RenderResult> {
  const i18n = await createTestI18n();
  return render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>);
}
