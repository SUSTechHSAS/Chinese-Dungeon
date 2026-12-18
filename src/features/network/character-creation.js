import { PROFESSIONS } from './game-setup.js';

export const PROFESSION_SELECTION_CAPABILITY = 'profession-selection-v1';
export function isCharacterCreationRequest(value) {
  return (
    value?.protocol === 2 &&
    typeof value.connectionId === 'string' &&
    value.connectionId.length <= 256 &&
    typeof value.requestId === 'string' &&
    value.requestId.length > 0 &&
    value.requestId.length <= 64 &&
    Array.isArray(value.professions) &&
    value.professions.length === PROFESSIONS.length &&
    value.professions.every((entry, index) => entry === PROFESSIONS[index])
  );
}
