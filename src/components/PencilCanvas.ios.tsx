// En iPad: la hoja de notas usa PencilKit, el mismo sistema de Apple que Notas y Freeform.
// La barra de herramientas (pluma, lápiz, marcador, acuarela, borrador, lazo, regla, colores) es la de Apple, igualita.
// Con "Solo dibujar con el Apple Pencil" (Ajustes del iPad) el dedo mueve la hoja y el lápiz escribe, como en Notas.
// Si la app instalada es vieja y no trae PencilKit (antes de la 0.7.3), se usa la hoja de siempre.
import React, { forwardRef } from 'react';
import { Platform, TurboModuleRegistry, type ViewStyle } from 'react-native';
import type { PencilRef } from './PencilCanvas';
export type { PencilRef } from './PencilCanvas';

type Lib = typeof import('react-native-pencil-kit');
let lib: Lib | null = null;
let ok = false;
try {
  if (Platform.OS === 'ios' && (Platform as { isPad?: boolean }).isPad && TurboModuleRegistry.get('RNPencilKitUtil')) {
    lib = require('react-native-pencil-kit') as Lib;
    ok = lib.PencilKitUtil.isPencilKitAvailable();
  }
} catch {
  ok = false;
}

/** true en un iPad con la app nueva: se usa la hoja de Apple. */
export const pencilKitReady = ok;

export const PencilCanvas = forwardRef<PencilRef, { style?: ViewStyle; onChange?: () => void; onReady?: () => void; policy?: 'default' | 'pencilonly' | 'anyinput' }>(function PencilCanvas({ style, onChange, onReady, policy = 'default' }, ref) {
  if (!lib || !ok) return null;
  const View = lib.default;
  return (
    <View ref={ref as never} style={style} drawingPolicy={policy} isOpaque={false} backgroundColor="transparent"
      alwaysBounceVertical={false} alwaysBounceHorizontal={false}
      onCanvasViewDrawingDidChange={() => onChange?.()} onCanvasViewDidFinishRendering={() => onReady?.()} />
  );
});
