/** A nickname is the identity on trusted, password-free local servers. */
export const NAME_RESUME_CAPABILITY = 'name-resume-v1';

export function cleanPlayerName(value) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>&"']/g, '').trim() : '';
}

/** Keep the original 24-character birth rule; saved display names may include a legacy suffix. */
export function playerBirthName(value) {
  return cleanPlayerName(value).slice(0, 24);
}
