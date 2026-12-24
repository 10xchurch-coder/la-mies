// La hoja de Apple (PencilKit) solo existe en iPad: ver PencilCanvas.ios.tsx. En Android, la web y la compu no hay nada acá.
import React, { forwardRef } from 'react';
import type { ViewStyle } from 'react-native';

export type PencilRef = {
  showToolPicker: () => void;
  hideToolPicker: () => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
  getBase64Data: () => Promise<string>;
  getBase64PngData: (o: { scale?: number }) => Promise<string>;
  loadBase64Data: (b64: string) => Promise<void>;
};

export const pencilKitReady = false;

export const PencilCanvas = forwardRef<PencilRef, { style?: ViewStyle; onChange?: () => void; onReady?: () => void; policy?: 'default' | 'pencilonly' | 'anyinput' }>(function PencilCanvas() {
  return null;
});
