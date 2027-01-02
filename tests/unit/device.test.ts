import { describe, expect, it } from 'vitest';
import { isPhoneHints } from '../../src/rendering/device';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15';
const ANDROID_PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36';

describe('riconoscimento del telefono', () => {
  it('un iPhone o un Android di telefono sono telefoni, anche con il mouse collegato', () => {
    expect(isPhoneHints({ coarse: false, shortSide: 390, userAgent: IPHONE })).toBe(true);
    expect(isPhoneHints({ coarse: true, shortSide: 412, userAgent: ANDROID_PHONE })).toBe(true);
  });

  it('un dito su uno schermo piccolo è un telefono, un computer no', () => {
    expect(isPhoneHints({ coarse: true, shortSide: 360, userAgent: MAC })).toBe(true);
    expect(isPhoneHints({ coarse: false, shortSide: 390, userAgent: MAC })).toBe(false);
    expect(isPhoneHints({ coarse: false, shortSide: 1080, userAgent: MAC })).toBe(false);
  });

  it('un iPad resta fuori: ha lo schermo grande e non è un telefono', () => {
    expect(isPhoneHints({ coarse: true, shortSide: 820, userAgent: IPAD })).toBe(false);
  });
});
