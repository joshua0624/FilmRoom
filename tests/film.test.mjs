import test from 'node:test';
import assert from 'node:assert/strict';
import { videoId, clock, replay, remember, position } from '../lib/film.ts';

test('film URLs and thumbnails resolve to the same video', () => {
  for (const url of [
    'https://youtu.be/abcd1234_-x?si=1',
    'https://www.youtube.com/watch?list=3&v=abcd1234_-x&t=10',
    'https://youtube.com/embed/abcd1234_-x',
  ]) {
    assert.equal(videoId(url), 'abcd1234_-x');
  }
  assert.equal(videoId('https://youtu.be/short'), undefined);
});

test('replays include eight seconds of buildup without seeking before kickoff', () => {
  assert.equal(replay(5), 0);
  assert.equal(replay(105.5), 97.5);
  assert.equal(clock(3612.5), '60:12');
});

test('resume positions are per game and unavailable storage is optional', () => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => data.get(key),
      setItem: (key, value) => data.set(key, value),
    },
  });
  try {
    remember('a', 97, 180);
    assert.equal(position('a').time, 97);
    assert.equal(position('b').time, 0);
    data.set('film:a', 'corrupt');
    assert.equal(position('a').time, 0);
  } finally {
    delete globalThis.localStorage;
  }
});
