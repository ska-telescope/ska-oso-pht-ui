import globalAxios from 'axios';
import { useLayoutEffect, useRef } from 'react';
import { useMsal } from '@azure/msal-react';
import { acquireAccessToken, createRequestInterceptor } from './auth';
import { isLocalhost, setLocalTokenProvider } from './localAuthToken';

// A layout effect, so the interceptor is in place before any child's mount effect (a passive
// effect, run later) makes its first request. The MSAL instance is in a ref so it is read at
// request time instead of re-registering when it changes. Modelled on ska-oso-odt-ui's hook.
export function useAxiosInterceptor() {
  const { instance } = useMsal();
  const instanceRef = useRef(instance);
  instanceRef.current = instance;

  useLayoutEffect(() => {
    const interceptorId = globalAxios.interceptors.request.use((request) =>
      createRequestInterceptor(instanceRef.current)(request)
    );
    if (isLocalhost()) {
      setLocalTokenProvider(async () => {
        const account = instanceRef.current.getAllAccounts()?.[0];
        return account ? acquireAccessToken(instanceRef.current, account) : null;
      });
    }

    return () => {
      globalAxios.interceptors.request.eject(interceptorId);
    };
  }, []);
}

export default useAxiosInterceptor;
