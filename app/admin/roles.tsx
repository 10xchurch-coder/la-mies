// Roles y permisos: las personas de cada rol (de la iglesia y de finanzas), los permisos sueltos
// de cada persona y a quién le llegan los avisos de ausencias y el informe semanal.
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header, Screen } from '@/components/Screen';
import { Button, Card, SectionTitle } from '@/components/ui';
import { listProfiles, setChurchRecipients, setFinanceRole } from '@/lib/api';
import { FIN_ROLES, PERM_GROUPS, ROLES, hasRole, isTopRole, roleLabel, rolesLabel, type Perm, type RoleKey } from '@/lib/perms';
import { useRouter } from 'expo-router';
import { errorMessage, supabase } from '@/lib/supabase';
import { useAuth } from '@/store/auth';
import { useKeyboardHeight } from '@/lib/keyboard';
import { colors } from '@/theme';
import type { Profile } from '@/types';
import { tx } from '@/lib/i18n';

type ChurchRole = Exclude<RoleKey, 'member'>;
type FinRole = 'treasurer' | 'secretary' | 'viewer';
const CHURCH_ROLES = ROLES.filter((r) => r.key !== 'member');

function Picker({ visible, title, people, onPick, onPickMany, onClose }: { visible: boolean; title: string; people: Profile[]; onPick: (p: Profile) => void; onPickMany?: (ps: Profile[]) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  React.useEffect(() => { if (!visible) { setSel([]); setQ(''); } }, [visible]);
  const n = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = people.filter((p) => n(p.display_name).includes(n(q.trim())));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, paddingBottom: kb ? 12 : insets.bottom + 12, marginBottom: kb, height: kb ? '55%' : '75%' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.text }}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={20} color={colors.text} /></Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 12, backgroundColor: colors.bgSoft, paddingHorizontal: 12, marginBottom: 8 }}>
          <Feather name="search" size={16} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar')} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 16, color: colors.text }} autoFocus />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled">
          {shown.map((p) => (
            <Pressable key={p.id} onPress={() => (onPickMany ? setSel((v) => (v.includes(p.id) ? v.filter((x) => x !== p.id) : [...v, p.id])) : onPick(p))} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {onPickMany ? <Feather name={sel.includes(p.id) ? 'check-square' : 'square'} size={20} color={sel.includes(p.id) ? colors.green : colors.muted} /> : null}
              <Text style={{ flex: 1, fontSize: 15, fontWeight: '700', color: colors.text }}>{p.display_name}</Text>
            </Pressable>
          ))}
          {!shown.length ? <Text style={{ color: colors.muted, padding: 12 }}>{tx('Nadie con ese nombre. Solo aparecen los que ya tienen cuenta en la app.')}</Text> : null}
        </ScrollView>
        {onPickMany ? (
          <View style={{ paddingTop: 10 }}>
            <Button title={sel.length ? tx('Agregar ({n})', { n: sel.length }) : tx('Elegí a una o varias personas')} disabled={!sel.length}
              onPress={() => onPickMany(people.filter((p) => sel.includes(p.id)))} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function RoleCard({ label, hint, people, canEdit, onAdd, onRemove }: { label: string; hint: string; people: Profile[]; canEdit: boolean; onAdd: () => void; onRemove: (p: Profile) => void }) {
  return (
    <Card style={{ gap: 8, padding: 12 }}>
      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.text }}>{label} <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '600' }}>({people.length})</Text></Text>
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{hint}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {people.map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingLeft: 12, paddingRight: canEdit ? 6 : 12, borderRadius: 18, backgroundColor: colors.greenSoft }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.greenText }}>{p.display_name}</Text>
            {canEdit ? (
              <Pressable onPress={() => onRemove(p)} hitSlop={8} accessibilityLabel={tx('Quitar a {display_name}', { display_name: p.display_name })} style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="x" size={15} color={colors.greenText} />
              </Pressable>
            ) : null}
          </View>
        ))}
        {canEdit ? (
          <Pressable onPress={onAdd} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1.5, borderColor: colors.green, borderStyle: 'dashed' }}>
            <Feather name="plus" size={15} color={colors.green} />
            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.green }}>{tx('Agregar')}</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

function Recipients({ title, hint, people, value, onChange }: { title: string; hint: string; people: Profile[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <Card style={{ gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{title}</Text>
      <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17 }}>{hint}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {people.map((p) => {
          const on = value.includes(p.id);
          return (
            <Pressable key={p.id} onPress={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={{ height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: on ? colors.green : colors.input, backgroundColor: on ? colors.greenSoft : colors.bg, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {on ? <Feather name="check" size={14} color={colors.greenText} /> : null}
              <Text style={{ fontSize: 13, fontWeight: on ? '800' : '600', color: on ? colors.greenText : colors.text }}>{p.display_name}</Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

export default function Roles() {
  const { church, profile, isAdmin, financeLevel, refreshProfile } = useAuth();
  const router = useRouter();
  const iAmTop = isTopRole(profile?.role);
  const [people, setPeople] = useState<Profile[]>([]);
  const [absence, setAbsence] = useState<string[]>(church?.absence_recipients ?? []);
  const [report, setReport] = useState<string[]>(church?.report_recipients ?? []);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<{ kind: 'church'; role: ChurchRole; label: string } | { kind: 'fin'; role: FinRole; label: string } | { kind: 'perm'; perm: Perm; label: string } | null>(null);
  // Permisos sueltos: quién tiene cada permiso (por su rol o dado aparte) y un buscador para la lista de personas.
  const [permRows, setPermRows] = useState<{ profile_id: string; perms: string[]; overrides: Record<string, boolean> }[]>([]);
  const [extraPerms, setExtraPerms] = useState<Perm[]>([]);
  const [choosingPerm, setChoosingPerm] = useState(false);
  const [find, setFind] = useState('');

  const load = useCallback(() => {
    listProfiles().then(setPeople).catch(() => undefined);
    supabase.rpc('church_permissions').then(({ data }) => setPermRows((data ?? []) as { profile_id: string; perms: string[]; overrides: Record<string, boolean> }[]));
  }, []);
  useFocusEffect(load);

  const leaders = useMemo(() => people.filter((p) => p.role !== 'member' || (p.extra_roles ?? []).length > 0), [people]);

  const changeRole = async (p: Profile, role: ChurchRole, add: boolean) => {
    const { error } = await supabase.rpc(add ? 'add_member_role' : 'remove_member_role', { p_user: p.id, p_role: role });
    if (error) Alert.alert(tx('No se pudo'), errorMessage(error));
    load();
    if (p.id === profile?.id) refreshProfile();
  };
  const setFin = async (p: Profile, role: FinRole | null) => {
    try {
      await setFinanceRole(p.id, role);
    } catch (e) {
      Alert.alert(tx('No se pudo'), errorMessage(e));
    }
    load();
    if (p.id === profile?.id) refreshProfile();
  };

  const allPerms = useMemo(() => PERM_GROUPS.flatMap((g) => g.perms), []);
  const grantedApart = (k: Perm) => people.filter((p) => permRows.find((r) => r.profile_id === p.id)?.overrides?.[k] === true);
  // Siempre se muestra el Modo presentación; los demás permisos aparecen si alguien los tiene dados aparte (o si se eligió uno recién).
  const permCards = useMemo(() => allPerms.filter((x) => x.key === 'presentar.usar' || extraPerms.includes(x.key) || permRows.some((r) => r.overrides?.[x.key] === true)), [allPerms, extraPerms, permRows]);
  const setPerm = async (ps: Profile[], k: Perm, state: 'grant' | 'default') => {
    for (const p of ps) {
      const { error } = await supabase.rpc('set_permission', { p_profile: p.id, p_perm: k, p_state: state });
      if (error) { Alert.alert(tx('No se pudo'), errorMessage(error)); break; }
    }
    load();
    if (ps.some((p) => p.id === profile?.id)) refreshProfile();
  };
  const norm = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const listed = find.trim() ? people.filter((p) => norm(p.display_name).includes(norm(find.trim()))) : people;

  const pick = (p: Profile) => {
    const pk = picking;
    setPicking(null);
    if (!pk) return;
    if (pk.kind === 'perm') { setPerm([p], pk.perm, 'grant'); return; }
    if (pk.kind === 'church') {
      if (isTopRole(p.role) && !iAmTop) {
        Alert.alert(tx('{display_name} es {roleLabel}', { display_name: p.display_name, roleLabel: roleLabel(p.role).toLowerCase() }), tx('Solo otro pastor o administrador de la app lo puede cambiar.'));
        return;
      }
      changeRole(p, pk.role, true);
    } else {
      setFin(p, pk.role);
    }
  };

  const saveRecipients = async () => {
    setBusy(true);
    try {
      await setChurchRecipients(absence, report);
      await refreshProfile();
      Alert.alert(tx('Guardado'));
    } catch (e) {
      Alert.alert(tx('No se pudo'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const canChurch = (role: ChurchRole) => isAdmin && (!isTopRole(role) || iAmTop);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={tx('Roles y permisos')} subtitle={tx('Tocá Agregar para elegir a alguien')} back />
      <Screen>
        <SectionTitle>{tx('Roles de la iglesia')}</SectionTitle>
        {!isAdmin ? <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Solo el pastor y el administrador de la app dan roles y permisos. Acá podés ver quién tiene cada uno.')}</Text> : null}
        {CHURCH_ROLES.map((r) => (
          <RoleCard key={r.key} label={r.label} hint={r.hint}
            people={people.filter((p) => hasRole(p, r.key))}
            canEdit={canChurch(r.key as ChurchRole)}
            onAdd={() => setPicking({ kind: 'church', role: r.key as ChurchRole, label: r.label })}
            onRemove={(p) => {
              if (p.id === profile?.id && isTopRole(r.key)) { Alert.alert(tx('No te podés quitar a vos mismo')); return; }
              Alert.alert(tx('Quitar a {display_name}', { display_name: p.display_name }), tx('Deja de ser {label}. Si tiene otros roles, los conserva.', { label: r.label.toLowerCase() }), [
                { text: tx('Cancelar'), style: 'cancel' }, { text: tx('Quitar'), style: 'destructive', onPress: () => changeRole(p, r.key as ChurchRole, false) },
              ]);
            }} />
        ))}
        <Text style={{ fontSize: 12, color: colors.muted }}>{tx('{n} miembros sin rol. Una persona puede tener varios roles: agregala en cada uno.', { n: people.filter((p) => p.role === 'member' && !(p.extra_roles ?? []).length).length })}</Text>

        <SectionTitle>{tx('Finanzas')}</SectionTitle>
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17, marginTop: -8 }}>
          {tx('El pastor y el administrador de la app ven y hacen todo en finanzas. La secretaría puede ver y cargar movimientos (se lo podés sacar en sus permisos). Los demás no ven nada de finanzas si no tienen uno de estos roles.')}
        </Text>
        {FIN_ROLES.map((r) => (
          <RoleCard key={r.key} label={r.label} hint={r.hint}
            people={people.filter((p) => p.finance_role === r.key || (r.key === 'treasurer' && p.finance_role === 'manager'))}
            canEdit={isAdmin || financeLevel >= 4}
            onAdd={() => setPicking({ kind: 'fin', role: r.key, label: r.label })}
            onRemove={(p) => setFin(p, null)} />
        ))}
        <SectionTitle>{tx('Dar un permiso a varias personas')}</SectionTitle>
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17, marginTop: -8 }}>
          {tx('Para dar una sola cosa sin dar un rol. Por ejemplo: quién puede manejar el Modo presentación. Tocá Agregar y elegí a una o varias personas.')}
        </Text>
        {permCards.map((x) => (
          <RoleCard key={x.key} label={x.label}
            hint={tx('Además de los que ya lo tienen por su rol ({n}).', { n: permRows.filter((r) => r.perms.includes(x.key) && r.overrides?.[x.key] !== true).length })}
            people={grantedApart(x.key)} canEdit={isAdmin}
            onAdd={() => setPicking({ kind: 'perm', perm: x.key, label: x.label })}
            onRemove={(p) => setPerm([p], x.key, 'default')} />
        ))}
        {isAdmin ? <Button title={tx('Dar otro permiso')} variant="outline" icon="plus" onPress={() => setChoosingPerm(true)} /> : null}

        <SectionTitle>{tx('Permisos por persona')}</SectionTitle>
        <Text style={{ fontSize: 12, color: colors.muted, lineHeight: 17, marginTop: -8 }}>
          {tx('Cada rol trae sus permisos, pero a cualquiera le podés dar o sacar uno suelto. Por ejemplo: que alguien sin rol pueda editar el calendario, o que una secretaría no vea finanzas.')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 12, backgroundColor: colors.bgSoft, paddingHorizontal: 12 }}>
          <Feather name="search" size={16} color={colors.muted} />
          <TextInput value={find} onChangeText={setFind} placeholder={tx('Buscar a alguien por su nombre')} placeholderTextColor={colors.muted} style={{ flex: 1, fontSize: 16, color: colors.text }} autoCorrect={false} />
          {find ? <Pressable onPress={() => setFind('')} hitSlop={10} accessibilityLabel={tx('Borrar')}><Feather name="x" size={18} color={colors.muted} /></Pressable> : null}
        </View>
        {!listed.length ? <Text style={{ fontSize: 13, color: colors.muted }}>{tx('Nadie con ese nombre. Solo aparecen los que ya tienen cuenta en la app.')}</Text> : null}
        <Card style={{ padding: 0 }}>
          {listed.map((p, i) => (
            <Pressable key={p.id} onPress={() => router.push({ pathname: '/admin/permisos', params: { id: p.id } })} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{p.display_name}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{rolesLabel(p)}{p.finance_role && p.finance_role !== 'none' ? ` · ${FIN_ROLES.find((f) => f.key === (p.finance_role === 'manager' ? 'treasurer' : p.finance_role))?.label ?? ''}` : ''}</Text>
              </View>
              <Feather name="sliders" size={18} color={colors.green} />
            </Pressable>
          ))}
        </Card>

        <SectionTitle>{tx('¿A quién le llegan los avisos?')}</SectionTitle>
        <Recipients title={tx('Ausencias del fin de semana')} hint={tx('Quiénes faltaron 1, 2 o 3+ semanas, con el mensaje de WhatsApp listo. Pueden ser jefes de ruta o cualquiera con un rol: a todos les llega el mismo informe. Si no elegís a nadie, le llega al pastor y a la secretaría.')} people={leaders} value={absence} onChange={setAbsence} />
        <Recipients title={tx('Informe semanal y mensual')} hint={tx('El domingo a la tarde (después de la asistencia) y el 1.º de cada mes. La parte de finanzas solo la ven los que tienen acceso a finanzas.')} people={leaders} value={report} onChange={setReport} />
        {isAdmin ? <Button title={tx('Guardar avisos')} onPress={saveRecipients} loading={busy} /> : null}
      </Screen>
      <Picker visible={!!picking} title={picking ? tx('Agregar a {label}', { label: picking.label }) : ''}
        people={people.filter((p) => (picking?.kind === 'church' ? !hasRole(p, picking.role) : picking?.kind === 'perm' ? !(permRows.find((r) => r.profile_id === p.id)?.perms ?? []).includes(picking.perm) : p.finance_role !== picking?.role))}
        onPick={pick}
        onPickMany={picking?.kind === 'perm' ? (ps) => { const pk = picking; setPicking(null); setPerm(ps, pk.perm, 'grant'); } : undefined}
        onClose={() => setPicking(null)} />
      <Modal visible={choosingPerm} transparent animationType="slide" onRequestClose={() => setChoosingPerm(false)}>
        <Pressable onPress={() => setChoosingPerm(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, height: '75%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: colors.text }}>{tx('¿Qué permiso querés dar?')}</Text>
            <Pressable onPress={() => setChoosingPerm(false)} hitSlop={10} accessibilityLabel={tx('Cerrar')}><Feather name="x" size={20} color={colors.text} /></Pressable>
          </View>
          <ScrollView>
            {PERM_GROUPS.map((g) => (
              <View key={g.title}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.muted, marginTop: 12, marginBottom: 2 }}>{g.title}</Text>
                {g.perms.map((x) => (
                  <Pressable key={x.key} accessibilityRole="button" style={{ paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }}
                    onPress={() => { setChoosingPerm(false); setExtraPerms((v) => (v.includes(x.key) ? v : [...v, x.key])); setPicking({ kind: 'perm', perm: x.key, label: x.label }); }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{x.label}</Text>
                    {x.hint ? <Text style={{ fontSize: 12, color: colors.muted }}>{x.hint}</Text> : null}
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
