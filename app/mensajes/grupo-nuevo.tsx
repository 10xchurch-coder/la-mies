// Armar un grupo de chat. Dos maneras:
//  · de una (pastor, secretaría o líderes): Mujeres, Varones, Jóvenes, Equipo o Maestros, con todos los que corresponden;
//  · eligiendo a las personas una por una.
// Después se le puede cambiar el nombre y sumar o sacar gente desde "Info del grupo".
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, Field, Loading, SectionTitle } from '@/components/ui';
import { Face } from '@/components/Face';
import { norm } from '@/lib/desk';
import { dmPeople, type DmPerson } from '@/lib/dm';
import { TEMPLATES, groupCreate, type GroupTemplate } from '@/lib/groups';
import { errorMessage } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';

export default function GrupoNuevo() {
  const router = useRouter();
  const { isStaff, isLeader } = useAuth();
  const canTemplate = isStaff || isLeader;
  const [people, setPeople] = useState<DmPerson[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [template, setTemplate] = useState<GroupTemplate | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { dmPeople().then((l) => setPeople(l.filter((p) => !p.i_blocked))).catch(() => setPeople([])); }, []);
  const shown = useMemo(() => {
    const k = norm(q.trim());
    return (people ?? []).filter((p) => !k || norm(p.name).includes(k));
  }, [people, q]);
  const toggle = (id: string) => setPicked((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const create = async (tpl: GroupTemplate | null, groupName: string) => {
    if (groupName.trim().length < 2) return Alert.alert(tx('Falta el nombre'), tx('Ponele un nombre al grupo.'));
    if (!tpl && !picked.size) return Alert.alert(tx('Elegí a las personas'), tx('Tocá los nombres de quienes van a estar en el grupo.'));
    Keyboard.dismiss();
    setBusy(true);
    try {
      const id = await groupCreate(groupName.trim(), [...picked], tpl);
      router.replace({ pathname: '/mensajes/grupo/[id]', params: { id, name: groupName.trim() } } as unknown as Href);
    } catch (e) {
      Alert.alert(tx('No se pudo armar el grupo'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Nuevo grupo')} subtitle={tx('Como en WhatsApp, dentro de la iglesia')} back />
      <Screen>
        {canTemplate ? (
          <>
            <SectionTitle>{tx('Armarlo de una')}</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TEMPLATES.map((t) => (
                <Pressable key={t.key} onPress={() => { setTemplate(t.key); setName(t.name); }} accessibilityRole="button"
                  style={{ width: '48%', padding: 12, borderRadius: 14, borderWidth: 2, borderColor: template === t.key ? colors.green : colors.border, backgroundColor: template === t.key ? colors.greenSoft : colors.bg, gap: 4 }}>
                  <Feather name={t.icon as 'heart'} size={20} color={colors.green} />
                  <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{t.name}</Text>
                  <Text style={{ fontSize: 12, color: colors.muted }}>{t.hint}</Text>
                </Pressable>
              ))}
            </View>
            {template ? (
              <Card style={{ gap: 8 }}>
                <Field label={tx('Nombre del grupo')} value={name} onChangeText={setName} maxLength={60} />
                <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Entran todos los que tienen la app y corresponden. Los que elijas abajo también se suman.')}</Text>
                <Button title={tx('Armar el grupo')} icon="users" onPress={() => create(template, name)} loading={busy} />
                <Button title={tx('Cancelar')} variant="ghost" small onPress={() => { setTemplate(null); setName(''); }} />
              </Card>
            ) : null}
            <SectionTitle>{tx('O elegí a las personas')}</SectionTitle>
          </>
        ) : null}
        {!template ? <Field label={tx('Nombre del grupo')} value={name} onChangeText={setName} placeholder={tx('Ej: Coro, Jóvenes del sábado, Familia Gómez')} maxLength={60} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 12, backgroundColor: colors.bgSoft, paddingHorizontal: 12 }}>
          <Feather name="search" size={18} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar por nombre')} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 16, color: colors.text }} accessibilityLabel={tx('Buscar por nombre')} />
        </View>
        {!template ? <Button title={tx('Armar el grupo ({n})', { n: picked.size })} icon="users" onPress={() => create(null, name)} loading={busy} disabled={!picked.size} /> : null}
        {people === null ? <Loading /> : (
          <Card style={{ padding: 0 }}>
            {shown.map((p, i) => {
              const on = picked.has(p.id);
              return (
                <Pressable key={p.id} onPress={() => toggle(p.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, backgroundColor: on ? colors.greenSoft : undefined }}>
                  <Face name={p.name} path={p.photo_path} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{p.name}</Text>
                    {p.title ? <Text style={{ fontSize: 12, color: colors.muted }}>{p.title}</Text> : null}
                  </View>
                  <Feather name={on ? 'check-circle' : 'circle'} size={22} color={on ? colors.green : colors.border} />
                </Pressable>
              );
            })}
          </Card>
        )}
      </Screen>
    </View>
  );
}
