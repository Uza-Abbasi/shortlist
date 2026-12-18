/**
 * Shortlist — settings storage, in the user's private UserProperties.
 * Each person's copy of Shortlist has its own script, so nothing is shared.
 */

const SETTINGS_PROPERTY = 'SHORTLIST_SETTINGS';

function loadSettings_() {
  const raw = PropertiesService.getUserProperties().getProperty(SETTINGS_PROPERTY);
  let parsed = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch (e) {
    parsed = null;
  }
  return normalizeSettings(parsed);
}

function storeSettings_(settings) {
  const clean = normalizeSettings(settings);
  PropertiesService.getUserProperties().setProperty(SETTINGS_PROPERTY, JSON.stringify(clean));
  return clean;
}
