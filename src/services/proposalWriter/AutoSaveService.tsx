import React from 'react';
import { useLocation } from 'react-router';
import { AUTO_SAVE_INTERVAL, NAV, PATH } from '@utils/constants.ts';
import { useNotify } from '@/utils/notify/useNotify';
import { useSaveDraft } from './useSaveDraft';
import { useLastSaved } from './ProposalWriterContext';

type AutoSave = () => void;

/**
 * Saves the draft once AUTO_SAVE_INTERVAL seconds have passed without a save, while on a page that
 * offers saving. Any save (the Save button, leaving a page, or this timer) starts the wait again.
 */
function useSaveOnTimer(autoSave: AutoSave, onSavePage: boolean) {
  const { lastSave } = useLastSaved();

  // autoSave is new on every render; the timer calls the latest without being restarted
  const autoSaveRef = React.useRef(autoSave);
  React.useEffect(() => {
    autoSaveRef.current = autoSave;
  }, [autoSave]);

  React.useEffect(() => {
    if (!onSavePage) {
      return;
    }
    const intervalId = setInterval(() => autoSaveRef.current(), AUTO_SAVE_INTERVAL * 1000);
    return () => clearInterval(intervalId);
    // Every save is a new lastSave, which restarts the wait; it is otherwise unused here
  }, [onSavePage, lastSave]);
}

/** Saves the draft when leaving a page that offers saving for another proposal page or home. */
function useSaveOnNavigation(autoSave: AutoSave, onSavePage: boolean, pathname: string) {
  // The page being left, and whether it offered saving. autoSave is new on every render, so this
  // effect runs on every render too, but it only saves when the page has changed
  const previousPathRef = React.useRef(pathname);
  const previousOnSavePageRef = React.useRef(onSavePage);

  React.useEffect(() => {
    const leftSavePage = previousPathRef.current !== pathname && previousOnSavePageRef.current;
    if (leftSavePage && (NAV.includes(pathname) || pathname === PATH[0])) {
      autoSave();
    }
    previousPathRef.current = pathname;
    previousOnSavePageRef.current = onSavePage;
  }, [pathname, onSavePage, autoSave]);
}

/**
 * Saves the draft automatically: on a timer, and on navigating away from a page. It sits above the
 * routes, so it sees every page change, however it was made.
 */
export function AutoSaveService() {
  const { pathname } = useLocation();
  const { saveDraft } = useSaveDraft();
  const { notifyError } = useNotify();
  const onSavePage = NAV.includes(pathname);

  // An automatic save shows nothing unless it fails
  const autoSave = () =>
    void saveDraft().then((result) => {
      if (result.status === 'error') {
        notifyError(result.error);
      }
    });

  useSaveOnTimer(autoSave, onSavePage);
  useSaveOnNavigation(autoSave, onSavePage, pathname);

  return null;
}
