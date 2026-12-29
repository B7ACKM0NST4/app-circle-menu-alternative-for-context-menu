import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState } from 'react';

/** Kann das Programm hier Maustasten abfangen? Unter KDE mit Wayland geht nur eine Tastenkombination. */
export function useMouseTriggers(): boolean {
  return useAnswer('mouse_triggers_available', true);
}

/** Gibt es hier überhaupt einen Auslöser? Unter GNOME mit Wayland noch nicht. */
export function useTriggerAvailable(): boolean {
  return useAnswer('trigger_available', true);
}

/** Öffnet unter KDE ein Rechtsklick auf den Desktop den Kreis? Dafür braucht es die Erweiterung. */
export function useDesktopRightClick(): boolean {
  return useAnswer('desktop_right_click_available', false);
}

function useAnswer(command: string, before: boolean): boolean {
  const [answer, setAnswer] = useState(before);
  useEffect(() => {
    void invoke<boolean>(command).then(setAnswer);
  }, [command]);
  return answer;
}
