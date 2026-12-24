/** Channel and card meta in Vietnamese, from the English InnerTube texts. */
import { describe, expect, it } from 'vitest';

import {
  clockMs,
  viPublished,
  viSubscribers,
  viViews,
} from '@/state/youtube-format';

describe('YouTube meta in Vietnamese', () => {
  it.each([
    ['23.1M subscribers', '23,1 Tr người đăng ký'],
    ['1.5K subscribers', '1,5 N người đăng ký'],
    ['1 subscriber', '1 người đăng ký'],
    ['2B subscribers', '2 T người đăng ký'],
  ])('subscribers: %s', (text, expected) => {
    expect(viSubscribers(text)).toBe(expected);
  });

  it.each([
    ['542K views', '542 N lượt xem'],
    ['1.2B views', '1,2 T lượt xem'],
    ['319,708 views', '319.708 lượt xem'],
    ['1 view', '1 lượt xem'],
    ['No views', 'Chưa có lượt xem'],
    ['123 watching', '123 người đang xem'],
    ['1.2K watching', '1,2 N người đang xem'],
  ])('views: %s', (text, expected) => {
    expect(viViews(text)).toBe(expected);
  });

  it.each([
    ['1 day ago', '1 ngày trước'],
    ['3 years ago', '3 năm trước'],
    ['2 months ago', '2 tháng trước'],
    ['6 weeks ago', '6 tuần trước'],
    ['5 hours ago', '5 giờ trước'],
    ['10 minutes ago', '10 phút trước'],
    ['30 seconds ago', '30 giây trước'],
    ['Streamed 2 weeks ago', 'Phát trực tiếp 2 tuần trước'],
    ['Premiered 4 days ago', 'Công chiếu 4 ngày trước'],
  ])('published: %s', (text, expected) => {
    expect(viPublished(text)).toBe(expected);
  });

  it('leaves what it does not know as it came', () => {
    expect(viSubscribers('lots of people')).toBe('lots of people');
    expect(viViews('Members only')).toBe('Members only');
    expect(viPublished('Premieres tomorrow')).toBe('Premieres tomorrow');
    expect(viViews('')).toBe('');
  });
});

describe('clockMs', () => {
  it.each([
    ['8:38', 518_000],
    ['1:02:03', 3_723_000],
    ['LIVE', 0],
    [undefined, 0],
  ])('reads %s as %i ms', (text, ms) => {
    expect(clockMs(text)).toBe(ms);
  });
});
