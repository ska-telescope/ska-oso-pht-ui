// On a remote deployment the browser sends the auth cookie, but on localhost (e.g. via the vite
// BACKEND_PROXY) it isn't sent, so publicAxios (client.ts) attaches a bearer token instead. The
// provider is registered by useAxiosInterceptor, which has access to MSAL.

type TokenProvider = () => Promise<string | null>;

let tokenProvider: TokenProvider | null = null;

export const isLocalhost = (): boolean =>
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export const setLocalTokenProvider = (provider: TokenProvider | null): void => {
  tokenProvider = provider;
};

export const getLocalToken = async (): Promise<string | null> => {
  if (!tokenProvider) {
    return null;
  }
  try {
    return await tokenProvider();
  } catch {
    return null;
  }
};
