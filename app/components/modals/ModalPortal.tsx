"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/** Renders a dialog at the end of <body>, and nothing during server rendering. */
export function ModalPortal({ children }: { children: ReactNode }) {
  const isMounted = useSyncExternalStore(emptySubscribe, getClientSnapshot, getServerSnapshot);
  return isMounted ? createPortal(children, document.body) : null;
}
