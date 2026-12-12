import { describe, expect, it } from 'vitest';
import { parseYouTubeUrl } from '@riff/lib/youtube';

describe('shared lib alias', () => {
  it('parses a youtu.be URL through @riff/lib', () => {
    expect(parseYouTubeUrl('https://youtu.be/dQw4w9WgXcQ')?.videoId).toBe(
      'dQw4w9WgXcQ',
    );
  });
});
