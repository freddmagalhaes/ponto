import type { AppState, AppStateStatus } from 'react-native';

export function listenForLockLifecycle(
  appState: Pick<typeof AppState, 'addEventListener' | 'currentState'>,
  android: boolean,
  isPromptOpen: () => boolean,
  onLeave: () => void,
  onReturn: () => void,
) {
  let foreground = appState.currentState === 'active';

  function leave() {
    if (!foreground || isPromptOpen()) return;
    foreground = false;
    onLeave();
  }

  function enter() {
    if (foreground) return;
    foreground = true;
    onReturn();
  }

  const subscriptions = [
    appState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') enter();
      if (state === 'background') leave();
    }),
  ];

  if (android) {
    // Android can change window focus without delivering a change event.
    subscriptions.push(appState.addEventListener('blur', leave), appState.addEventListener('focus', enter));
  }

  if (foreground) onReturn();
  return () => subscriptions.forEach(subscription => subscription.remove());
}
