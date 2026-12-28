import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Ohne vitest-globals räumt Testing Library nicht von selbst auf; sonst blieben Menüs aus früheren Tests stehen.
afterEach(cleanup);
