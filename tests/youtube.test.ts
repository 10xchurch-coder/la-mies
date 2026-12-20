import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseYouTube, ytEmbedUrl, ytFromUrl, ytPath } from '../src/lib/youtube';

test('parseYouTube: los links de siempre', () => {
  assert.deepEqual(parseYouTube('https://youtu.be/dQw4w9WgXcQ?si=abc'), { id: 'dQw4w9WgXcQ', start: 0 });
  assert.deepEqual(parseYouTube('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s'), { id: 'dQw4w9WgXcQ', start: 90 });
  assert.deepEqual(parseYouTube('https://youtube.com/shorts/dQw4w9WgXcQ'), { id: 'dQw4w9WgXcQ', start: 0 });
  assert.deepEqual(parseYouTube('https://youtu.be/dQw4w9WgXcQ?t=1m5s'), { id: 'dQw4w9WgXcQ', start: 65 });
  assert.equal(parseYouTube('https://example.com/video'), null);
});

test('ytPath -> link de la pantalla -> id de vuelta', () => {
  const url = ytEmbedUrl(ytPath('dQw4w9WgXcQ', 30))!;
  assert.match(url, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
  assert.deepEqual(ytFromUrl(url), { id: 'dQw4w9WgXcQ', start: 30 });
});
