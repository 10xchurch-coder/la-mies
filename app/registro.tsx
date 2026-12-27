import { PhoneField, phoneInputValue } from '@/components/PhoneField';
import { formatPhone, phoneProblem } from '@/lib/phone';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { suggestEmail } from '@/lib/emailTypo';
import { codeFromScan } from '@/lib/alta';
import { scannerAvailable, TicketScanner } from '@/components/TicketScanner';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { draftFromMeta } from '@/lib/alta';
import { inviteFromSearch, isPastorInvite } from '@/lib/churchSetup';
import { acceptPastorInvite } from '@/lib/churchSetupData';
import { takeSignupDraft } from '@/lib/signupDraft';
import { Header, Screen } from '@/components/Screen';
import { Button, Field, Loading } from '@/components/ui';
import { supabase, errorMessage } from '@/lib/supabase';
import { checkPassword, leakedCount, LEAKED_MSG } from '@/lib/password';
import { PasswordField } from '@/components/PasswordField';
import { WEB_URL } from '@/lib/share';
import { useAuth } from '@/store/auth';
import { colors, themed } from '@/theme';
import { LangSwitch } from '@/components/LangChoice';
import { tx } from '@/lib/i18n';
import { useLang } from '@/lib/i18nStore';

export default function Registro() {
  useLang(); // al cambiar de idioma esta pantalla se redibuja sola, sin perder lo escrito
  const router = useRouter();
  const { session, refreshProfile } = useAuth();
  const [name, setName] = useState('');
  // Si ya escribió correo y contraseña en el inicio, vienen cargados.
  const [draft] = useState(() => takeSignupDraft());
  const [email, setEmail] = useState(draft?.email ?? '');
  const [password, setPassword] = useState(draft?.password ?? '');
  // El enlace de la invitación de pastor trae el código ya escrito (se lee también de la dirección, por si la página recién abre).
  const { invitacion, cambiar } = useLocalSearchParams<{ invitacion?: string; cambiar?: string }>();
  const linked = (typeof invitacion === 'string' && invitacion) || (Platform.OS === 'web' && typeof window !== 'undefined' ? inviteFromSearch(window.location.search) : null) || '';
  const [code, setCode] = useState(linked.toUpperCase());
  useEffect(() => { if (linked) setCode((c) => c || linked.toUpperCase()); }, [linked]);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // Vino por el enlace o el QR de su iglesia: la iglesia ya está elegida y no tiene que escribir ningún código.
  const [scanned, setScanned] = useState(false); // leyó el QR con la cámara de la app: igual que venir por el enlace
  const fromLink = !!linked || scanned;
  const [editCode, setEditCode] = useState(false);
  // Sin enlace: la persona escanea el QR (entra directo) o busca su iglesia por nombre (manda un pedido que la iglesia acepta).
  const [mode, setMode] = useState<'elegir' | 'codigo'>('elegir');
  const [findQ, setFindQ] = useState('');
  const [found, setFound] = useState<{ id: string; name: string; city: string | null }[]>([]);
  const [chosen, setChosen] = useState<{ id: string; name: string; city: string | null } | null>(null);
  useEffect(() => {
    const q = findQ.trim();
    if (q.length < 3) { setFound([]); return; }
    let live = true;
    const t = setTimeout(() => {
      supabase.rpc('church_search', { p_q: q }).then(({ data }) => {
        if (live) setFound(Array.isArray(data) ? (data as { id: string; name: string; city: string | null }[]) : []);
      });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [findQ]);
  const [scan, setScan] = useState(false);
  // El nombre de la iglesia del código escrito: undefined = todavía no sabemos, null = no hay ninguna con ese código.
  const [preview, setPreview] = useState<{ name: string; city: string | null } | null | undefined>(undefined);
  useEffect(() => {
    const c = code.replace(/[^A-Za-z0-9]/g, '');
    if (c.length < 6 || isPastorInvite(code)) { setPreview(undefined); return; }
    let live = true;
    const t = setTimeout(() => {
      supabase.rpc('church_preview', { p_code: code }).then(({ data, error }) => {
        if (!live || error) return;
        const row = Array.isArray(data) ? data[0] : null;
        setPreview(row ? { name: String(row.name), city: row.city ? String(row.city) : null } : null);
      });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [code]);
  // "gmail.comc", "gmail.com.ar": se propone el correo bueno antes de crear la cuenta (si no, el correo de confirmación no llega).
  const emailFix = !session ? suggestEmail(email) : null;
  const [keptEmail, setKeptEmail] = useState<string | null>(null);
  const askEmail = !!emailFix && keptEmail !== email.trim().toLowerCase();

  const join = async (c = code, n = name, ph = phone) => {
    // Invitación de pastor (iglesia nueva): queda como pastor de esa iglesia y sigue con los primeros pasos. Lo valida la base.
    if (isPastorInvite(c)) { await acceptPastorInvite(c, n.trim(), formatPhone(ph)); await refreshProfile(); router.replace('/admin/alta' as Href); return; }
    const { error } = await supabase.rpc('join_church', { p_code: c.trim(), p_display_name: n.trim(), p_phone: formatPhone(ph) });
    if (error) throw error;
    await refreshProfile();
    // En el navegador del teléfono (vino por el enlace o el QR): "Ya estás en tu iglesia, ahora bajá la app".
    router.replace((Platform.OS === 'web' ? '/listo' : '/') as Href);
  };

  const requestJoin = async (churchId: string, n = name, ph = phone) => {
    const { error } = await supabase.rpc('request_join', { p_church: churchId, p_name: n.trim(), p_phone: formatPhone(ph) });
    if (error) throw error;
    router.replace('/esperando' as Href);
  };

  // Al crear la cuenta se guardan el nombre, el celular y el código. Cuando la persona confirma el correo
  // y entra, se la une a su iglesia sola, sin volver a llenar nada. Si el código no sirve, ve el formulario ya lleno.
  const meta = (session?.user?.user_metadata ?? {}) as { display_name?: string; phone?: string; join_code?: string; join_church_id?: string };
  const [autoJoining, setAutoJoining] = useState(!!(session && (meta.join_code || meta.join_church_id)));
  const tried = useRef(false);
  useEffect(() => {
    if (!session || tried.current) return;
    tried.current = true;
    // La cuenta se creó desde "Empezar" (una iglesia nueva): sigue allá, donde se crea su iglesia.
    if (draftFromMeta(session.user?.user_metadata)) { router.replace('/empezar' as Href); return; }
    if (meta.display_name) setName(meta.display_name);
    if (meta.phone) setPhone(phoneInputValue(meta.phone));
    if (meta.join_code) setCode(meta.join_code);
    (async () => {
      // Ya mandó un pedido para entrar: espera a que lo acepten.
      const { data: req } = await supabase.rpc('my_join_request');
      const r = Array.isArray(req) ? (req[0] as { church_name: string; status: string } | undefined) : undefined;
      if (r?.status === 'pendiente' && !cambiar) { router.replace('/esperando' as Href); return; }
      if (r?.status === 'pendiente' && cambiar) { setAutoJoining(false); return; }
      if (r?.status === 'rechazado' && !cambiar) { setMsg(tx('Tu pedido para entrar a {church} no fue aceptado. Hablá con tu iglesia o elegí otra.', { church: r.church_name })); setAutoJoining(false); return; }
      if (!meta.display_name) { setAutoJoining(false); return; }
      if (meta.join_code) await join(meta.join_code, meta.display_name, meta.phone ?? '');
      else if (meta.join_church_id) await requestJoin(meta.join_church_id, meta.display_name, meta.phone ?? '');
      else setAutoJoining(false);
    })().catch((e) => {
      setMsg(errorMessage(e));
      setAutoJoining(false);
    });
  }, [session]);

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      if (session) {
        if (code.trim()) await join();
        else if (chosen) await requestJoin(chosen.id);
        return;
      }
      if (askEmail) throw new Error(tx('Revisá tu correo: ¿quisiste decir {emailFix}?', { emailFix: emailFix ?? '' }));
      // Código que no es de ninguna iglesia (por ejemplo un enlace viejo, de antes de cambiar el código):
      // se frena acá, antes de crear la cuenta, para que no quede una cuenta sin iglesia.
      if (code.trim() && !isPastorInvite(code)) {
        const { data: found } = await supabase.rpc('church_preview', { p_code: code });
        if (!Array.isArray(found) || !found.length) throw new Error(tx('Ese código de iglesia no sirve (puede ser un enlace viejo). Pedile a tu iglesia el enlace nuevo.'));
      }
      const check = checkPassword(password, [name, email.split('@')[0] ?? '']);
      if (!check.ok) throw new Error(check.problems[0]);
      if (await leakedCount(password)) throw new Error(tx(LEAKED_MSG));
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: code.trim()
            ? { display_name: name.trim(), phone: formatPhone(phone), join_code: code.trim().toUpperCase() }
            : { display_name: name.trim(), phone: formatPhone(phone), join_church_id: chosen?.id ?? null, join_church_name: chosen?.name ?? null },
          emailRedirectTo: `${WEB_URL}/login`,
        },
      });
      if (error) throw error;
      // Si el correo ya tenía cuenta, Supabase no avisa: devuelve un usuario sin identidades y no manda nada.
      if (!data.session && data.user && (data.user.identities?.length ?? 0) === 0) {
        setMsg(tx('Ya hay una cuenta con ese correo. Volvé a Entrar; si no te acordás la contraseña, tocá "¿Olvidaste tu contraseña?".'));
        return;
      }
      if (!data.session) {
        // Pantalla aparte que avisa del correo y después vuelve sola a Entrar.
        router.replace(`/registro-enviado?email=${encodeURIComponent(email.trim().toLowerCase())}` as Href);
        return;
      }
      if (code.trim()) await join();
      else if (chosen) await requestJoin(chosen.id);
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (autoJoining) return <Loading />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={session ? tx('Unirme a mi iglesia') : tx('Crear cuenta')} back={!session} subtitle={fromLink && preview ? tx('Tu iglesia ya está elegida') : tx('Con el QR de tu iglesia o buscándola por nombre')} />
      <Screen style={{ gap: 16 }}>
        {!session ? <LangSwitch /> : null}
        {draft?.email && draft.password && !session ? (
          <Text style={styles.msg}>{tx('Ya cargamos tu correo y tu contraseña. Completá tu nombre, tu celular y el código de la iglesia, y tocá "Crear cuenta".')}</Text>
        ) : null}
        {fromLink && preview && !editCode ? (
          <View style={styles.church}>
            <Feather name="check-circle" size={22} color={colors.greenText} />
            <View style={{ flex: 1 }}>
              <Text style={styles.churchSmall}>{tx('Te vas a unir a')}</Text>
              <Text style={styles.churchName}>{preview.name}{preview.city ? ` · ${preview.city}` : ''}</Text>
            </View>
          </View>
        ) : null}
        <Field label={tx('Tu nombre')} hint={tx('(como te conocen en la iglesia)')} value={name} onChangeText={setName} autoCapitalize="words" />
        {!session ? (
          <>
            <Field label={tx('Correo')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
            {askEmail && emailFix ? (
              <View style={styles.fix}>
                <Text style={styles.fixText}>{tx('¿Quisiste decir {emailFix}?', { emailFix })}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title={tx('Sí, corregir')} small onPress={() => { setEmail(emailFix); setMsg(null); }} style={{ flex: 1 }} />
                  <Button title={tx('No, está bien')} small variant="outline" onPress={() => { setKeptEmail(email.trim().toLowerCase()); setMsg(null); }} style={{ flex: 1 }} />
                </View>
              </View>
            ) : null}
            <PasswordField label={tx('Contraseña')} value={password} onChangeText={setPassword} personal={[name, email.split('@')[0] ?? '']} />
          </>
        ) : null}
        <PhoneField label={tx('Tu celular')} hint={tx('(obligatorio, con el código de área: así te encontramos si la iglesia ya te tiene cargado)')} value={phone} onChangeText={setPhone} required />
        {fromLink && preview && !editCode ? (
          <Pressable onPress={() => setEditCode(true)} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.link}>{tx('¿No es tu iglesia? Escribir otro código')}</Text>
          </Pressable>
        ) : mode === 'elegir' && !code.trim() ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.ask}>{tx('¿Cuál es tu iglesia?')}</Text>
            {chosen ? (
              <View style={{ gap: 6 }}>
                <View style={styles.church}>
                  <Feather name="send" size={20} color={colors.greenText} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.churchSmall}>{tx('Vas a pedir entrar a')}</Text>
                    <Text style={styles.churchName}>{chosen.name}{chosen.city ? ` · ${chosen.city}` : ''}</Text>
                  </View>
                </View>
                <Text style={styles.note}>{tx('Tu iglesia tiene que aceptarte. Mientras tanto te mostramos que está en espera.')}</Text>
                <Pressable onPress={() => setChosen(null)} hitSlop={8}><Text style={styles.link}>{tx('Elegir otra iglesia')}</Text></Pressable>
              </View>
            ) : (
              <>
                {scannerAvailable ? (
                  scan ? (
                    <TicketScanner why={tx('Para leer el QR de tu iglesia hace falta permitir la cámara.')} onClose={() => setScan(false)}
                      onCode={(t) => { const c = codeFromScan(t); if (c) { setCode(c); setScan(false); setMode('codigo'); setScanned(true); setEditCode(false); } }} />
                  ) : (
                    <Button title={tx('Escanear el QR de la iglesia')} icon="camera" onPress={() => setScan(true)} />
                  )
                ) : null}
                {scannerAvailable ? <Text style={styles.note}>{tx('Con el QR entrás directo. Si no lo tenés a mano, buscá tu iglesia:')}</Text> : null}
                <Field label={tx('Buscá tu iglesia por nombre')} value={findQ} onChangeText={setFindQ} placeholder={tx('Ej: Bautista Victoria')} autoCorrect={false} />
                {found.map((c) => (
                  <Pressable key={c.id} onPress={() => { setChosen(c); setFindQ(''); }} accessibilityRole="button" style={styles.result}>
                    <Feather name="home" size={18} color={colors.green} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName}>{c.name}</Text>
                      {c.city ? <Text style={styles.resultCity}>{c.city}</Text> : null}
                    </View>
                    <Feather name="chevron-right" size={18} color={colors.muted} />
                  </Pressable>
                ))}
                {findQ.trim().length >= 3 && !found.length ? <Text style={styles.bad}>{tx('No encontramos esa iglesia. Probá con otra palabra del nombre.')}</Text> : null}
                <Pressable onPress={() => setMode('codigo')} hitSlop={8}><Text style={styles.link}>{tx('Tengo un código de la iglesia')}</Text></Pressable>
              </>
            )}
          </View>
        ) : (
          <>
            <Field label={tx('Código de la iglesia')} autoCapitalize="characters" autoCorrect={false} value={code} onChangeText={setCode} placeholder={tx('Ej: VICTORIA-2026')} />
            {preview ? (
              <Text style={styles.ok}>✔ {preview.name}{preview.city ? ` · ${preview.city}` : ''}</Text>
            ) : preview === null ? (
              <Text style={styles.bad}>{tx('No encontramos una iglesia con ese código. Revisalo o pedile el enlace a tu iglesia.')}</Text>
            ) : null}
            {scannerAvailable ? (
              scan ? (
                <TicketScanner why={tx('Para leer el QR de tu iglesia hace falta permitir la cámara.')} onClose={() => setScan(false)}
                  onCode={(t) => { const c = codeFromScan(t); if (c) { setCode(c); setScan(false); setScanned(true); setEditCode(false); } }} />
              ) : (
                <Button title={tx('Leer el QR de la iglesia')} icon="camera" variant="outline" onPress={() => setScan(true)} />
              )
            ) : null}
            {!fromLink ? <Pressable onPress={() => { setMode('elegir'); setCode(''); }} hitSlop={8}><Text style={styles.link}>{tx('No tengo código: buscar mi iglesia por nombre')}</Text></Pressable> : null}
          </>
        )}
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
        <Button title={!code.trim() && chosen ? (session ? tx('Pedir entrar') : tx('Crear cuenta y pedir entrar')) : session ? tx('Unirme') : tx('Crear cuenta')} onPress={submit} loading={busy} disabled={!name.trim() || (!code.trim() && !chosen) || !!phoneProblem(phone, true) || (!session && (!email || !password))} />
        <Text style={styles.note}>
          {tx('Tus datos y los contactos que marques los ve solo tu iglesia. Los administradores de la iglesia ven todo; vos elegís con quién más compartir cada contacto.')}
        </Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = themed(() => StyleSheet.create({
  msg: { color: colors.amberText, backgroundColor: colors.amberSoft, padding: 10, borderRadius: 10, fontSize: 13, lineHeight: 18 },
  church: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.greenSoft, padding: 14, borderRadius: 12 },
  churchSmall: { fontSize: 13, color: colors.greenText },
  churchName: { fontSize: 17, fontWeight: '800', color: colors.greenText },
  fix: { gap: 8, backgroundColor: colors.amberSoft, padding: 10, borderRadius: 10, marginTop: -6 },
  fixText: { fontSize: 14, fontWeight: '700', color: colors.amberText },
  ok: { fontSize: 14, fontWeight: '700', color: colors.green, marginTop: -8 },
  bad: { fontSize: 13, color: colors.amberText, marginTop: -8, lineHeight: 18 },
  ask: { fontSize: 15, fontWeight: '800', color: colors.text },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  resultName: { fontSize: 15, fontWeight: '800', color: colors.text },
  resultCity: { fontSize: 13, color: colors.muted },
  link: { fontSize: 13, color: colors.green, fontWeight: '700', textAlign: 'center' },
  note: { fontSize: 12, color: colors.muted, lineHeight: 17, textAlign: 'center' },
}));
