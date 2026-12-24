/**
 * Home smart input (mobile spec §6.2): one box, classified into a video
 * link, a refused address (never sent as a search) or a YouTube query.
 */
import { describe, expect, it } from 'vitest';

import { classifyHomeInput } from '@/state/home-input';

describe('classifyHomeInput', () => {
  it('is empty for blank input', () => {
    expect(classifyHomeInput('')).toEqual({ kind: 'empty' });
    expect(classifyHomeInput('   ')).toEqual({ kind: 'empty' });
  });

  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?t=30',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
    '  https://www.youtube.com/live/dQw4w9WgXcQ  ',
  ])('reads %s as a video link', (input) => {
    expect(classifyHomeInput(input)).toEqual({
      kind: 'video',
      url: input.trim(),
    });
  });

  it('adds the missing scheme to a pasted YouTube video link', () => {
    expect(classifyHomeInput('youtu.be/dQw4w9WgXcQ')).toEqual({
      kind: 'video',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(classifyHomeInput('youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      kind: 'video',
      url: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });

  it.each([
    ['/btw what is a riff', 'what is a riff'],
    ['  /BTW   giải thích "kick off" ', 'giải thích "kick off"'],
    ['/btw https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ'],
    ['/btw see vnexpress.net/abc', 'see vnexpress.net/abc'],
    ['/btw', ''],
  ])('reads %s as a quick-chat command, never a search', (input, question) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'btw', question });
  });

  it.each([
    ['watch this https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ'],
    ['My lesson youtu.be/dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ'],
    [
      'xem (https://www.youtube.com/watch?v=dQw4w9WgXcQ).',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    ],
    [
      'https://youtu.be/dQw4w9WgXcQ via https://example.com/x',
      'https://youtu.be/dQw4w9WgXcQ',
    ],
  ])('opens the one YouTube link inside %s', (input, url) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'video', url });
  });

  it('opens a link pasted twice', () => {
    expect(
      classifyHomeInput(
        'https://youtu.be/dQw4w9WgXcQ https://youtu.be/dQw4w9WgXcQ',
      ),
    ).toEqual({ kind: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' });
  });

  it('opens a link typed with one slash after the scheme', () => {
    expect(classifyHomeInput('https:/youtu.be/dQw4w9WgXcQ')).toEqual({
      kind: 'video',
      url: 'https:/youtu.be/dQw4w9WgXcQ',
    });
  });

  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3 https://youtu.be/abc123XYZ-_',
    'vnexpress.net#abc please',
    'example.com#token=abc',
    '(vnexpress.net)',
    '"google.com.vn"',
    '"mailto:someone@example.com"',
    'https:/example.com/x',
    'see http:/example.com',
    'youtu.be',
    'see vnexpress.net/abc please',
    'đọc (vnexpress.net/abc)',
    'open example.com?token=abc now',
    'router 192.168.1.10/admin password',
    'go to localhost:5173/x',
    'two https://youtu.be/dQw4w9WgXcQ https://youtu.be/abc123XYZ-_',
    'my channel https://www.youtube.com/ here',
    'riff://open/this',
    'file:/etc/passwd',
    'tel:0901234567',
    'https://vnexpress.net/abc',
    'https://www.youtube.com/',
    'https://www.youtube.com/watch?v=short',
    'ftp://example.com/file',
    'javascript:alert(1)',
    'mailto:someone@example.com',
    'vnexpress.net/abc',
    'vnexpress.net',
    'vnexpress.net.',
    'youtube.com',
    '//youtube.com/watch',
    'someone@example.com',
    '192.168.1.10/admin',
    'localhost:5173/x',
    '[::1]/x',
    'see https://example.com/?token=abc',
  ])('refuses the address %s instead of searching it', (input) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'invalid-link' });
  });

  it.each([
    // An 11-letter word is not a video id.
    'programming',
    'dQw4w9WgXcQ',
    'english',
    'learn english speaking',
    'TED talk: how to learn',
    'what does vnexpress.net mean',
    'what is node.js?',
    'do you say and/or in speech',
    'open 24/7',
    'Re:Zero',
    'Re:Zero opening',
    'TED:talks',
    'e.g.',
    'u.s.',
    // A lone dotted word whose ending is no common TLD.
    'node.js',
    'will.i.am',
    'main.py',
    '(README.md)',
    '3.5',
    'học tiếng Anh',
  ])('searches %s on YouTube', (input) => {
    expect(classifyHomeInput(`  ${input} `)).toEqual({
      kind: 'search',
      query: input,
    });
  });
});

describe('a pasted channel link', () => {
  const ID = 'UCsooa4yRKGN_zEE8iknghZA';

  it.each([
    'https://www.youtube.com/@TEDEd',
    'youtube.com/@TEDEd',
    'https://m.youtube.com/@TEDEd/videos?si=abc#top',
    'Xem kênh này https://youtube.com/@TEDEd nhé',
    '(https://youtube.com/@TEDEd)',
    'youtube.com/@TEDEd youtube.com/@tededs/'.replace('tededs', 'tEdEd'),
  ])('opens the handle of %s', (input) => {
    expect(classifyHomeInput(input)).toEqual({
      kind: 'channel',
      link: { handle: '@TEDEd' },
    });
  });

  it.each([
    `https://www.youtube.com/channel/${ID}`,
    `youtube.com/channel/${ID}/videos`,
    `music.youtube.com/channel/${ID}?si=abc`,
  ])('opens the channel id of %s', (input) => {
    expect(classifyHomeInput(input)).toEqual({
      kind: 'channel',
      link: { channelId: ID },
    });
  });

  it('keeps a video link ahead of a channel link', () => {
    expect(
      classifyHomeInput(
        'youtube.com/@TEDEd https://youtu.be/abc123XYZ-_',
      ),
    ).toEqual({ kind: 'video', url: 'https://youtu.be/abc123XYZ-_' });
  });

  it.each([
    'https://www.youtube.com/@',
    'youtube.com/channel/abc',
    'youtube.com/c/TEDEd',
    'youtube.com/@TEDEd/watch/secret',
    'https://example.com/@TEDEd',
    'ftp://youtube.com/@TEDEd',
    'youtube.com/@TEDEd youtube.com/@BBC',
  ])('refuses %s', (input) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'invalid-link' });
  });

  it('searches a handle typed alone', () => {
    expect(classifyHomeInput('@TEDEd')).toEqual({
      kind: 'search',
      query: '@TEDEd',
    });
  });
});

describe('local and www hosts', () => {
  it.each([
    'www.something',
    'WWW.example',
    'router.lan',
    'nas.local',
    'jira.internal',
  ])('are addresses, never searched: %s', (input) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'invalid-link' });
  });
});

describe('a pasted playlist link', () => {
  const LIST = 'PLEZFal6VaZpjfwbBVbH16rToicwdj6w57';

  it.each([
    `https://www.youtube.com/playlist?list=${LIST}`,
    `youtube.com/playlist?list=${LIST}&si=secret`,
    `m.youtube.com/playlist?list=${LIST}`,
    `Nghe cái này: https://www.youtube.com/playlist?list=${LIST}.`,
  ])('opens the playlist: %s', (input) => {
    expect(classifyHomeInput(input)).toEqual({
      kind: 'playlist',
      playlistId: LIST,
    });
  });

  it('opens a video with the playlist it was linked in', () => {
    expect(
      classifyHomeInput(
        `https://www.youtube.com/watch?v=mGmI9kGA_fA&list=${LIST}&index=5`,
      ),
    ).toMatchObject({
      kind: 'video',
      playlist: { playlistId: LIST, position: 5 },
    });
    expect(
      classifyHomeInput(`youtu.be/mGmI9kGA_fA?list=${LIST}`),
    ).toMatchObject({
      kind: 'video',
      url: `https://youtu.be/mGmI9kGA_fA?list=${LIST}`,
      playlist: { playlistId: LIST, position: null },
    });
  });

  it.each(['index=0', 'index=-2', 'index=abc'])(
    'leaves the position unknown for %s',
    (index) => {
      expect(
        classifyHomeInput(`youtu.be/mGmI9kGA_fA?list=${LIST}&${index}`),
      ).toMatchObject({ playlist: { position: null } });
    },
  );

  it.each(['RDmGmI9kGA_fA', 'WL', 'LL', 'LM', 'a b', '../x'])(
    'just opens the video for list=%s',
    (list) => {
      const input = `https://youtube.com/watch?v=mGmI9kGA_fA&list=${encodeURIComponent(list)}`;
      expect(classifyHomeInput(input)).toEqual({
        kind: 'video',
        url: input,
      });
    },
  );

  it.each([
    ['WL', 'login'],
    ['LL', 'login'],
    ['LM', 'login'],
    ['RDmGmI9kGA_fA', 'mix'],
    ['RDCLAK5uy_abcdefghij', 'mix'],
  ])('refuses playlist?list=%s (%s)', (list, reason) => {
    expect(classifyHomeInput(`youtube.com/playlist?list=${list}`)).toEqual({
      kind: 'closed-playlist',
      reason,
    });
  });

  it.each([
    'youtube.com/playlist',
    'youtube.com/playlist?list=',
    'youtube.com/playlist?list=short',
    `youtube.com/playlist?list=${'P'.repeat(65)}`,
    'youtube.com/playlist?list=PL%2F..%2F..%2Fxxxxxxxx',
    `example.com/playlist?list=${LIST}`,
    // Two lists, or a list and a channel: not clear which one.
    `youtube.com/playlist?list=${LIST} youtube.com/playlist?list=PLother00000001`,
    `youtube.com/playlist?list=${LIST} youtube.com/@TEDEd`,
  ])('refuses %s, searching nothing', (input) => {
    expect(classifyHomeInput(input)).toEqual({ kind: 'invalid-link' });
  });

  it('keeps a video link ahead of a playlist link', () => {
    expect(
      classifyHomeInput(
        `youtube.com/playlist?list=${LIST} https://youtu.be/mGmI9kGA_fA`,
      ),
    ).toEqual({ kind: 'video', url: 'https://youtu.be/mGmI9kGA_fA' });
  });
});
