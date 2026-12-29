/**
 * Dictionary service: FreeDictionaryAPI.com with Datamuse as backup.
 * Response shapes are trimmed from real responses.
 */
jest.mock('../../src/utils/api-client', () => ({ fetchWithTimeout: jest.fn() }));

const { fetchWithTimeout } = require('../../src/utils/api-client');
const { fetchDefinition, formatDefinition } = require('../../src/services/dictionary-api');

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const fail = (status) => ({ ok: false, status, json: async () => { throw new Error('not json'); } });
const entry = (word, definition, partOfSpeech = 'noun') => ok({
  word,
  entries: [{
    partOfSpeech,
    pronunciations: [{ type: 'ipa', text: '/x/', tags: [] }],
    senses: [{ definition, examples: ['An example.'], synonyms: ['a', 'b', 'c', 'd'], antonyms: [] }]
  }]
});
const unknown = (word) => ok({ word, entries: [] });
const urls = () => fetchWithTimeout.mock.calls.map(([url]) => url);

beforeEach(() => fetchWithTimeout.mockReset());

describe('primary service', () => {
  it('maps a definition and does not call the backup', async () => {
    fetchWithTimeout.mockResolvedValueOnce(entry('saloon', '(US) A tavern.'));
    const def = await fetchDefinition('Saloon');
    expect(def).toEqual({
      word: 'saloon', phonetic: '/x/', partOfSpeech: 'noun', definition: '(US) A tavern.',
      example: 'An example.', synonyms: ['a', 'b', 'c'], antonyms: []
    });
    expect(urls()).toEqual(['https://freedictionaryapi.com/api/v1/entries/en/saloon']);
    expect(formatDefinition(def)).toBe('📖 saloon (noun): (US) A tavern.');
  });

  it('retries capitalized for proper nouns', async () => {
    fetchWithTimeout.mockResolvedValueOnce(unknown('monday')).mockResolvedValueOnce(entry('Monday', 'A day.'));
    expect((await fetchDefinition('monday')).word).toBe('Monday');
    expect(urls()[1]).toMatch(/\/en\/Monday$/);
  });

  it('returns null for an unknown word without calling the backup', async () => {
    fetchWithTimeout.mockResolvedValueOnce(unknown('zzzxqy')).mockResolvedValueOnce(unknown('Zzzxqy'));
    expect(await fetchDefinition('zzzxqy')).toBeNull();
    expect(fetchWithTimeout).toHaveBeenCalledTimes(2);
  });

  it('skips senses that have no definition text', async () => {
    fetchWithTimeout.mockResolvedValueOnce(ok({
      word: 'x',
      entries: [{ partOfSpeech: 'noun', senses: [] },
        { partOfSpeech: 'verb', senses: [{ definition: '' }, { definition: 'Real.' }] }]
    }));
    expect(await fetchDefinition('x')).toMatchObject({ partOfSpeech: 'verb', definition: 'Real.' });
  });
});

describe('backup service', () => {
  const backup = ok([{ word: 'saloon', defs: ['n\tA tavern. '] }]);

  it.each([
    ['blocked (403)', () => Promise.resolve(fail(403))],
    ['rate limited (429)', () => Promise.resolve(fail(429))],
    ['timing out', () => Promise.reject(new Error('Request timed out'))],
    ['returning an unexpected body', () => Promise.resolve(ok({ error: 'x' }))]
  ])('is used when the primary is %s', async (_name, primary) => {
    fetchWithTimeout.mockImplementationOnce(primary).mockResolvedValueOnce(backup);
    expect(await fetchDefinition('saloon')).toMatchObject({
      word: 'saloon', partOfSpeech: 'noun', definition: 'A tavern.'
    });
    expect(urls()[1]).toBe('https://api.datamuse.com/words?sp=saloon&md=d&max=1');
  });

  it.each([
    ['no match', []],
    ['a different word', [{ word: 'anguish', defs: ['n\tPain.'] }]],
    ['no definitions', [{ word: 'saloon' }]]
  ])('returns null on %s', async (_name, body) => {
    fetchWithTimeout.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(ok(body));
    expect(await fetchDefinition('saloon')).toBeNull();
  });

  it('throws when both services fail, e.g. once Datamuse requires a key', async () => {
    fetchWithTimeout.mockResolvedValueOnce(fail(503)).mockResolvedValueOnce(fail(401));
    await expect(fetchDefinition('saloon')).rejects.toThrow('API error: 401');
  });
});
