import { type Href, type ImperativeRouter, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/**
 * Navigates back when stack history exists, or replaces with a fallback route
 * so back actions never dispatch an unhandled GO_BACK action.
 */
export function goBackOrReplace(router: ImperativeRouter, fallback: Href): void {
  if (router.canGoBack()) {
    router.back();
    return;
  }

  router.replace(fallback);
}

/**
 * Returns a safe back handler and intercepts hardware back presses on Android
 * when there is no previous screen in the navigation stack.
 */
export function useBackFallback(fallback: Href): () => void {
  const router = useRouter();
  const fallbackRef = useRef(fallback);

  useEffect(() => {
    fallbackRef.current = fallback;
  }, [fallback]);

  const handleBack = useCallback(() => {
    goBackOrReplace(router, fallbackRef.current);
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (router.canGoBack()) {
          return false;
        }

        router.replace(fallbackRef.current);
        return true;
      });

      return () => {
        subscription.remove();
      };
    }, [router]),
  );

  return handleBack;
}
