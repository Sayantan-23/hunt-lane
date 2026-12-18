import { APP_CONFIG } from './app';

jest.mock('expo-constants', () => ({ expoConfig: { hostUri: '192.168.1.42:8081' } }));

describe('APP_CONFIG', () => {
  it('defines the core application identity metadata', () => {
    expect(APP_CONFIG.name).toBe('HuntLane');
    expect(APP_CONFIG.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it.each([
    [undefined, 'http://192.168.1.42:8080'],
    ['https://web.example.test/', 'https://web.example.test'],
  ])('uses %s or the Metro host for all web links', (webUrl, origin) => {
    const env = jest.replaceProperty(process, 'env', {
      ...process.env,
      EXPO_PUBLIC_WEB_URL: webUrl,
    });
    try {
      jest.isolateModules(() => {
        const { APP_CONFIG: configured } = jest.requireActual<typeof import('./app')>('./app');
        expect(configured.links).toEqual({
          website: origin,
          privacy: `${origin}/privacy`,
          terms: `${origin}/terms`,
          resumes: `${origin}/app/resumes`,
        });
      });
    } finally {
      env.restore();
    }
  });
});
