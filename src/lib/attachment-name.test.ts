/// <reference types="jest" />
import { displayName, storageName } from './attachment-name';

test('makes a safe, unique key and shows the original-ish name back', () => {
  const key = storageName('Flight ticket (KLM)/é.pdf', 1700000000000);
  expect(key).toBe('1700000000000-Flight_ticket_KLM_.pdf');
  expect(displayName(key)).toBe('Flight_ticket_KLM_.pdf');
  expect(storageName('???', 1)).toBe('1-_');
  expect(storageName('', 1)).toBe('1-file');
});
