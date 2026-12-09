// Face ID / huella / código del teléfono.
// LockGate: para toda la app (solo si la persona lo activó en Ajustes). Se pide al abrir y al volver del fondo después de un rato.
// SectionLock: para finanzas y administración. Se pide al entrar a esas partes y queda abierto mientras la app siga abierta.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { setSectionUnlocked, useSectionUnlocked } from '@/lib/lockPref';
import * as LocalAuthentication from 'expo-local-authentication';
import { Feather } from '@expo/vector-icons';
import { colors, themed } from '../theme';
import { Button } from './ui';
import { tx } from '@/lib/i18n';

const RELOCK_AFTER_MS = 2 * 60 * 1000;

export async function biometricsAvailable(): Promise<{ available: boolean; label: string }> {
  try {
    const hw = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    return { available: hw && enrolled, label: face ? tx('Face ID') : tx('huella o código') };
  } catch {
    return { available: false, label: tx('código') };
  }
}

export function LockGate({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const [locked, setLocked] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const authenticate = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { available } = await biometricsAvailable();
      if (!available) {
        // Sin Face ID ni código configurado no hay con qué bloquear.
        setLocked(false);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: tx('Desbloqueá La Mies'),
        cancelLabel: tx('Cancelar'),
        fallbackLabel: tx('Usar el código del teléfono'),
        disableDeviceFallback: false,
      });
      if (res.success) setLocked(false);
      else setError(tx('No se pudo verificar. Probá de nuevo.'));
    } catch {
      setError(tx('No se pudo verificar. Probá de nuevo.'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLocked(false);
      return;
    }
    setLocked(true);
    // En Android, pedir la huella en el mismo instante en que abre la app falla; esperamos un momento.
    const t = setTimeout(authenticate, 450);
    return () => clearTimeout(t);
  }, [enabled, authenticate]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        if (backgroundAt.current === null) backgroundAt.current = Date.now();
      } else if (state === 'active') {
        const away = backgroundAt.current ? Date.now() - backgroundAt.current : 0;
        backgroundAt.current = null;
        if (away > RELOCK_AFTER_MS) {
          setLocked(true);
          authenticate();
        }
      }
    });
    return () => sub.remove();
  }, [enabled, authenticate]);

  if (!locked) return <>{children}</>;

  return (
    <View style={styles.wrap}>
      <View style={styles.badge}>
        <Feather name="lock" size={34} color="#FFFFFF" />
      </View>
      <Text style={styles.title}>{tx('La Mies')}</Text>
      <Text style={styles.text}>{tx('Desbloqueá con Face ID, huella o el código del teléfono')}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={tx('Desbloquear')} onPress={authenticate} loading={busy} style={{ alignSelf: 'stretch', marginTop: 12 }} />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  badge: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  text: { fontSize: 14, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  error: { fontSize: 13, color: colors.red, textAlign: 'center' },
}));

/** Pide Face ID / huella / código. true si se pudo (o si el teléfono no tiene con qué bloquear). */
async function verify(prompt: string): Promise<boolean> {
  const { available } = await biometricsAvailable();
  if (!available) return true;
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: prompt, cancelLabel: tx('Cancelar'), fallbackLabel: tx('Usar el código del teléfono'), disableDeviceFallback: false,
  });
  return res.success;
}

/** Al volver del fondo después de este tiempo (app cerrada o teléfono bloqueado), finanzas y administración se cierran de nuevo. */
const SECTION_RELOCK_MS = 60 * 1000;

/**
 * El candado de finanzas y administración: tapa la pantalla hasta que se pone Face ID / huella / código.
 * `active`: la persona está en una de esas partes y tiene que poner el código.
 */
export function SectionLock({ active, enabled, onCancel }: { active: boolean; enabled: boolean; onCancel: () => void }) {
  const open = useSectionUnlocked();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const away = useRef<number | null>(null);

  // Cerrar la app o bloquear el teléfono vuelve a cerrar el candado.
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') { if (away.current === null) away.current = Date.now(); }
      else if (state === 'active') {
        const t = away.current ? Date.now() - away.current : 0;
        away.current = null;
        if (t > SECTION_RELOCK_MS) setSectionUnlocked(false);
      }
    });
    return () => sub.remove();
  }, [enabled]);

  const ask = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      if (await verify(tx('Entrar a finanzas y administración'))) setSectionUnlocked(true);
      else setError(tx('No se pudo verificar. Probá de nuevo.'));
    } catch {
      setError(tx('No se pudo verificar. Probá de nuevo.'));
    } finally {
      setBusy(false);
    }
  }, []);

  const show = enabled && active && !open;
  useEffect(() => {
    if (!show) return;
    setError(null);
    const t = setTimeout(ask, 350);
    return () => clearTimeout(t);
  }, [show, ask]);

  if (!show) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { zIndex: 60 }]}>
      <View style={styles.badge}>
        <Feather name="lock" size={34} color="#FFFFFF" />
      </View>
      <Text style={styles.title}>{tx('Parte protegida')}</Text>
      <Text style={styles.text}>{tx('Finanzas y administración piden Face ID, huella o el código del teléfono. Una vez que lo ponés, queda abierto hasta que cierres la app.')}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={tx('Desbloquear')} onPress={ask} loading={busy} style={{ alignSelf: 'stretch', marginTop: 12 }} />
      <Pressable onPress={onCancel} accessibilityRole="button" style={{ padding: 12 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.muted }}>{tx('Volver')}</Text>
      </Pressable>
    </View>
  );
}
