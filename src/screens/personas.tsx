// Personas: los contactos de la calle, las visitas y los miembros de la iglesia, con su cara.
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Header } from '@/components/Screen';
import { Face } from '@/components/Face';
import { Choice, Empty, Segmented, Tag } from '@/components/ui';
import { listGroups, listPeople } from '@/lib/api';
import { INTEREST_LABEL, PROMISE_LABEL, STATUS_LABEL, allGroupsLabel, fmtRelativeDay, groupWord } from '@/lib/format';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import { CONTENT_MAX_WIDTH, useLayout } from '@/lib/layout';
import type { Contact, Group } from '@/types';
import { tx } from '@/lib/i18n';

type Scope = 'street' | 'visitor' | 'member' | 'all';
type Filter = 'all' | 'mine' | 'promised' | 'very' | 'week';
type MemberFilter = 'all' | 'unbaptized';
/** Cómo se ordena la lista. null = lo de siempre (la calle, los más nuevos; los demás, A a Z). */
type Sort = 'new' | 'old' | 'az';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function Personas() {
  const router = useRouter();
  const { session, church } = useAuth();
  const [rows, setRows] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [scope, setScope] = useState<Scope>('street');
  const [filter, setFilter] = useState<Filter>('all');
  const [mfilter, setMfilter] = useState<MemberFilter>('all');
  const [route, setRoute] = useState<string>('all');
  const [q, setQ] = useState('');
  const [sortBy, setSortBy] = useState<Sort | null>(null);
  const { isWide } = useLayout();
  const cols = isWide ? 2 : 1;

  useFocusEffect(
    useCallback(() => {
      listPeople().then(setRows).catch(() => undefined);
      listGroups().then(setGroups).catch(() => undefined);
    }, []),
  );

  const me = session?.user.id;
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);
  const sort: Sort = sortBy ?? (scope === 'street' ? 'new' : 'az');
  const shown = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const s = norm(q.trim());
    return rows
      .filter((c) => {
        if (scope === 'street' && c.status !== 'contact') return false;
        if (scope === 'visitor' && c.status !== 'visitor') return false;
        if (scope === 'member' && c.status !== 'member') return false;
        if (route !== 'all' && c.group_id !== route) return false;
        if (scope === 'street') {
          if (filter === 'mine' && c.created_by !== me) return false;
          if (filter === 'promised' && !c.promise_day) return false;
          if (filter === 'very' && c.interest !== 'very') return false;
          if (filter === 'week' && new Date(c.created_at).getTime() < weekAgo) return false;
        }
        if (scope === 'member' || scope === 'visitor') {
          if (mfilter === 'unbaptized' && (c.baptized || c.baptized_on)) return false;
        }
        if (s && !norm(`${c.name} ${c.address_hint ?? ''} ${c.address ?? ''} ${c.phone ?? ''}`).includes(s)) return false;
        return true;
      })
      .sort((a, b) => (sort === 'new' ? b.created_at.localeCompare(a.created_at) : sort === 'old' ? a.created_at.localeCompare(b.created_at) : a.name.localeCompare(b.name)));
  }, [rows, scope, filter, mfilter, route, q, me, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => ({
    street: rows.filter((c) => c.status === 'contact').length,
    visitor: rows.filter((c) => c.status === 'visitor').length,
    member: rows.filter((c) => c.status === 'member').length,
  }), [rows]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header
        back
        title={tx('Personas')}
        subtitle={tx('{member} miembros · {visitor} visitas · {street} contactos', { member: counts.member, visitor: counts.visitor, street: counts.street })}
        right={
          <Pressable onPress={() => router.push('/persona/nueva')} accessibilityRole="button" accessibilityLabel={tx('Agregar persona')} style={styles.add}>
            <Feather name="user-plus" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 14 }}>{tx('Agregar')}</Text>
          </Pressable>
        }
      />
      <View style={styles.filters}>
        <Segmented
          options={[{ value: 'street', label: tx('Calle') }, { value: 'visitor', label: tx('Visitas') }, { value: 'member', label: tx('Miembros') }, { value: 'all', label: tx('Todos') }]}
          value={scope}
          onChange={setScope}
        />
        <View style={styles.search}>
          <Feather name="search" size={20} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={tx('Buscar por nombre, calle o teléfono')} placeholderTextColor="#8B918C" style={{ flex: 1, fontSize: 15, color: colors.text }} accessibilityLabel={tx('Buscar')} />
        </View>
        {/* Ordenar: para encontrar a alguien que se cargó hoy y no recordás el nombre, "Más nuevos" lo pone arriba. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Feather name="bar-chart-2" size={16} color={colors.muted} style={{ transform: [{ rotate: '90deg' }] }} />
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{tx('Ordenar:')}</Text>
          <Choice options={[{ value: 'new', label: tx('Más nuevos') }, { value: 'old', label: tx('Más viejos') }, { value: 'az', label: tx('A a Z') }]} value={sort} onChange={(v) => setSortBy(v as Sort)} />
        </View>
        {scope === 'street' ? (
          <Choice
            options={[{ value: 'all', label: tx('Todos') }, { value: 'mine', label: tx('Míos') }, { value: 'promised', label: tx('Prometieron') }, { value: 'very', label: tx('Muy interesados') }, { value: 'week', label: tx('Esta semana') }]}
            value={filter}
            onChange={setFilter}
          />
        ) : (
          <>
            {groups.length ? (
              <Choice
                options={[{ value: 'all', label: allGroupsLabel(church?.grouping) }, ...groups.map((g) => ({ value: g.id, label: g.name }))]}
                value={route}
                // tocar otra vez la ruta elegida la saca (vuelve a todas)
                onChange={(v) => setRoute(v === route ? 'all' : v)}
              />
            ) : null}
            {scope === 'member' || scope === 'visitor' ? (
              <Choice options={[{ value: 'all', label: tx('Todos') }, { value: 'unbaptized', label: tx('Sin bautizar') }]} value={mfilter} onChange={(v) => setMfilter(v === mfilter ? 'all' : v)} />
            ) : null}
          </>
        )}
      </View>
      <FlatList
        key={cols}
        data={shown}
        keyExtractor={(c) => c.id}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 10 } : undefined}
        contentContainerStyle={styles.list}
        initialNumToRender={20}
        ListEmptyComponent={
          scope === 'street'
            ? <Empty icon="map-pin" title={tx('Todavía no hay contactos acá')} text={tx('Cuando marques una casa durante una salida, aparece en esta lista.')} />
            : <Empty icon="users" title={tx('No hay nadie acá todavía')} text={tx('Tocá Agregar para cargar a una persona. La secretaría puede marcarla como miembro.')} />
        }
        renderItem={({ item: c }) => (
          <Pressable onPress={() => router.push({ pathname: '/contacto/[id]', params: { id: c.id } })} accessibilityRole="button" style={({ pressed }) => [styles.card, cols > 1 && { maxWidth: '49.5%' }, pressed && { backgroundColor: colors.bgSoft }]}>
            <Face name={c.name} path={c.photo_path} size={48} />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 }} numberOfLines={1}>{c.name}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  {c.age ? `${c.age}` : ''}{c.age && c.sex ? ' · ' : ''}{c.sex === 'm' ? tx('Hombre') : c.sex === 'f' ? tx('Mujer') : ''}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {c.status !== 'contact' ? <Tag text={STATUS_LABEL[c.status]} tone={c.status === 'member' ? 'green' : 'blue'} /> : <Tag text={INTEREST_LABEL[c.interest]} tone={c.interest === 'very' ? 'green' : c.interest === 'some' ? 'blue' : c.interest === 'none' ? 'red' : 'gray'} />}
                {c.promise_day && c.status === 'contact' ? <Tag text={tx('Prometió: {PROMISE_LABEL}{v1}', { PROMISE_LABEL: PROMISE_LABEL[c.promise_day], v1: c.pickup && c.pickup_time ? tx(' · buscarlo {pickup_time}', { pickup_time: c.pickup_time }) : '' })} tone="amber" /> : null}
                {c.baptized || c.baptized_on ? <Tag text={tx('Bautizado')} tone="blue" /> : c.discipleship_since ? <Tag text={tx('En discipulado')} tone="blue" /> : null}
                {c.group_id && groupName.get(c.group_id) ? <Tag text={groupName.get(c.group_id) as string} tone="gray" /> : null}
                {c.profile_id ? <Tag text={tx('Usa la app')} tone="gray" /> : null}
              </View>
              {c.status === 'contact' ? <Text style={{ fontSize: 12, color: colors.muted }}>{c.address_hint ?? tx('Sin calle')} · {fmtRelativeDay(c.created_at)}</Text>
                : sort !== 'az' ? <Text style={{ fontSize: 12, color: colors.muted }}>{tx('Agregado {when}', { when: fmtRelativeDay(c.created_at) })}</Text> : null}
            </View>
            <Feather name="chevron-right" size={20} color={colors.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.green },
  filters: { paddingHorizontal: 16, gap: 10, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  list: { padding: 16, gap: 10, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: colors.input },
  card: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
}));
