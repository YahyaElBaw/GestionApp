import { parseCookies } from './cookie.util';

describe('cookie.util', () => {
  it('returns empty object for undefined or empty cookie header', () => {
    expect(parseCookies()).toEqual({});
    expect(parseCookies('')).toEqual({});
  });

  it('parses multiple cookies and URL-decoded values cleanly', () => {
    const parsed = parseCookies('theme=light; access_token=abc.123.xyz; label=%22Gestion%20App%22');
    expect(parsed).toEqual({
      theme: 'light',
      access_token: 'abc.123.xyz',
      label: '"Gestion App"',
    });
  });

  it('strips surrounding double quotes and tolerates malformed encodings', () => {
    const parsed = parseCookies('quoted="hello"; broken=%E0%A4%A');
    expect(parsed).toEqual({
      quoted: 'hello',
      broken: '%E0%A4%A',
    });
  });
});
