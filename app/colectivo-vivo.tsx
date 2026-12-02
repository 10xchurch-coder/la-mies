// Dirección vieja (avisos y enlaces que ya salieron): ahora el colectivo en vivo es una pestaña de "Colectivo".
import { Redirect, type Href } from 'expo-router';

export default function ColectivoVivo() {
  return <Redirect href={'/colectivo?vista=vivo' as Href} />;
}
