// Lugares que la Biblia nombra pero no ubican con certeza: se marcan donde los pone la tradición, siempre avisando
// que no está comprobado. Se ven en el Mapa bíblico y en el Atlas.
import { tx } from '@/lib/i18n';

export type LugarTradicion = { key: string; la: number; lo: number; refs: string[]; get name(): string; get about(): string };

export const TRADICION: LugarTradicion[] = [
  { key: 'eden', la: 31.0, lo: 47.44, refs: ['0.2.8', '0.2.10'],
    get name() { return tx('Huerto del Edén (tradición)'); },
    get about() { return tx('La Biblia nombra cuatro ríos: Pisón, Gihón, Hidekel (el Tigris) y el Éufrates (Génesis 2:10-14). Muchos lo ubican aquí, donde se juntan el Tigris y el Éufrates. No está comprobado: el diluvio cambió la tierra y nadie sabe el lugar exacto.'); } },
  { key: 'eden2', la: 39.3, lo: 40.6, refs: ['0.2.10'],
    get name() { return tx('Huerto del Edén (otra opinión)'); },
    get about() { return tx('Otros lo ubican en las montañas donde nacen el Tigris y el Éufrates, porque Génesis 2:10 dice que el río salía del Edén y de allí se repartía. Tampoco está comprobado.'); } },
  { key: 'arca', la: 39.7019, lo: 44.2983, refs: ['0.8.4'],
    get name() { return tx('El arca de Noé (tradición)'); },
    get about() { return tx('"Y reposó el arca… sobre los montes de Ararat" (Génesis 8:4). La Biblia nombra una región de montañas (el antiguo reino de Urartu), no un monte exacto. La tradición la ubica en el monte Ararat, en Turquía (5.137 m). No está comprobado.'); } },
  { key: 'babel', la: 32.54, lo: 44.42, refs: ['0.11.9'],
    get name() { return tx('La torre de Babel (tradición)'); },
    get about() { return tx('Se edificó "en la tierra de Sinar" (Génesis 11:2), el sur de Mesopotamia. La tradición la relaciona con Babilonia, que tenía una gran torre escalonada. El lugar exacto no está comprobado.'); } },
];
