const { createChildLogger } = require('../utils/logger');
const { fetchWithTimeout } = require('../utils/api-client');

const logger = createChildLogger('dictionary-api');

// Primary: https://freedictionaryapi.com (English Wiktionary data, no key, 1000 requests/hour)
const PRIMARY_BASE = 'https://freedictionaryapi.com/api/v1/entries/en';

// Backup: https://www.datamuse.com/api/
// Datamuse has announced that an API key will be required from 2027-02-01.
const BACKUP_BASE = 'https://api.datamuse.com/words';

// Shorter than the default so a hung primary still leaves time for the backup
const LOOKUP_TIMEOUT_MS = 5000;

const DATAMUSE_PARTS_OF_SPEECH = {
  n: 'noun',
  v: 'verb',
  adj: 'adjective',
  adv: 'adverb'
};

/**
 * Fetch JSON, treating any non-2xx response as an error
 * @param {string} url - URL to fetch
 * @returns {Promise<*>} Parsed JSON body
 */
async function fetchJson(url) {
  const response = await fetchWithTimeout(url, {}, LOOKUP_TIMEOUT_MS);
  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }
  return response.json();
}

/**
 * Look up one exact spelling on FreeDictionaryAPI.com
 * Unknown words come back as 200 with an empty entries array.
 * @param {string} word - Word to look up (case-sensitive)
 * @returns {Promise<Object|null>} Definition object or null if not found
 */
async function lookupPrimary(word) {
  const data = await fetchJson(`${PRIMARY_BASE}/${encodeURIComponent(word)}`);
  if (!Array.isArray(data?.entries)) {
    throw new Error('Unexpected response format');
  }

  for (const entry of data.entries) {
    const sense = entry.senses?.find(s => s.definition?.trim());
    if (sense) {
      return {
        word: data.word || word,
        phonetic: entry.pronunciations?.find(p => p.type === 'ipa')?.text || null,
        partOfSpeech: entry.partOfSpeech || null,
        definition: sense.definition.trim(),
        example: sense.examples?.[0] || null,
        synonyms: sense.synonyms?.slice(0, 3) || [],
        antonyms: sense.antonyms?.slice(0, 3) || []
      };
    }
  }

  return null;
}

/**
 * Look up a word on FreeDictionaryAPI.com, retrying capitalized because
 * proper nouns such as "Monday" only exist in that form.
 * @param {string} word - Lowercase word
 * @returns {Promise<Object|null>} Definition object or null if not found
 */
async function fetchFromPrimary(word) {
  return await lookupPrimary(word) ||
    await lookupPrimary(word.charAt(0).toUpperCase() + word.slice(1));
}

/**
 * Look up a word on Datamuse
 * @param {string} word - Lowercase word
 * @returns {Promise<Object|null>} Definition object or null if not found
 */
async function fetchFromBackup(word) {
  const data = await fetchJson(`${BACKUP_BASE}?sp=${encodeURIComponent(word)}&md=d&max=1`);
  if (!Array.isArray(data)) {
    throw new Error('Unexpected response format');
  }

  // "sp" is a pattern search, so only accept the word that was asked for
  const match = data.find(item => item.word?.toLowerCase() === word);
  if (!match?.defs?.length) {
    return null;
  }

  // Definitions look like "n\tA tavern, ..."
  const [tag, ...rest] = match.defs[0].split('\t');
  const definition = rest.join(' ').trim();
  if (!definition) {
    return null;
  }

  return {
    word: match.word,
    phonetic: null,
    partOfSpeech: DATAMUSE_PARTS_OF_SPEECH[tag.toLowerCase()] || null,
    definition,
    example: null,
    synonyms: [],
    antonyms: []
  };
}

/**
 * Fetch a definition, using the backup service only if the primary fails.
 * A word the primary doesn't know is reported as not found.
 * @param {string} word - Word to look up
 * @returns {Promise<Object|null>} Definition object or null if not found
 * @throws {Error} If both services fail
 */
async function fetchDefinition(word) {
  const normalized = word.toLowerCase();

  try {
    return await fetchFromPrimary(normalized);
  } catch (error) {
    logger.warn('Primary dictionary API failed, trying backup', { word, error: error.message });
  }

  try {
    return await fetchFromBackup(normalized);
  } catch (error) {
    logger.error('Backup dictionary API failed', { word, error: error.message });
    throw error;
  }
}

/**
 * Format a definition result for chat display
 * @param {Object} def - Definition object
 * @param {boolean} isCustom - Whether this is a custom definition
 * @returns {string} Formatted message
 */
function formatDefinition(def, isCustom = false) {
  if (!def) return null;

  let message = `📖 ${def.word}`;

  if (def.partOfSpeech) {
    message += ` (${def.partOfSpeech})`;
  }

  message += `: ${def.definition}`;

  if (isCustom) {
    message += ' [custom]';
  }

  return message;
}

module.exports = {
  fetchDefinition,
  formatDefinition
};
