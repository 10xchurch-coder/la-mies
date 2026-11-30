// "Para los chicos": la serie de libros de Abi y Tito y todo lo que la acompaña, gratis para descargar.
// Lo hace Iglesia Bautista Victoria y se ofrece a todas las iglesias de La Mies.
// Los archivos viven en la web de la iglesia (iglesiavictoria.com/libros); acá solo están los links.
// Sin nada de la base ni de la pantalla, para poder probarse solo.

import { tx } from './i18n';

const FILES = 'https://2946ca2e-3f82-402e-8d3d-fc07f74a9735.usrfiles.com/ugd/';
const MEDIA = 'https://static.wixstatic.com/media/';

export type KidsDownloadKind = 'libro' | 'colorear' | 'clase' | 'presentacion';

export type KidsDownload = {
  kind: KidsDownloadKind;
  title: string;
  detail: string;
  /** Para quién es: la familia en casa o el maestro en la clase. */
  forWho: 'familia' | 'maestro';
  url: string;
  sizeMb: number;
};

export type KidsBook = {
  id: string;
  title: string;
  lesson: string;
  blurb: string;
  ages: string;
  cover: string;
  ready: boolean;
  downloads: KidsDownload[];
};

/** Una imagen de Wix al tamaño que se pide, para no bajar la foto entera. */
export function wixImage(id: string, w: number, h: number): string {
  const ext = id.split('.').pop() ?? 'jpg';
  return MEDIA + id + '/v1/fill/w_' + w + ',h_' + h + ',al_c,q_80,enc_auto/tapa.' + (ext === 'png' ? 'png' : 'jpg');
}

export const KIDS_PAGE = 'https://www.iglesiavictoria.com/libros';

/** Adelanto de la película animada (próximamente). Se abre en el navegador del teléfono. */
export const KIDS_TRAILER = {
  video: 'https://d2ol7oe51mr4n9.cloudfront.net/user_3MOp2KrVxlULBbdqXUEM1sjRuXl/1366cf3b-0c06-47c2-a08c-2a832f9fe03e.mp4',
  poster: 'e60e65_edf2a0a233db42dbba7a8d387206a31f~mv2.jpg',
  seconds: 39,
};

export function kidsBooks(): KidsBook[] {
  return [
    {
      id: 'avion',
      title: tx('El avión de Tito'),
      lesson: tx('Compartir'),
      blurb: tx('Papá le regaló a Tito un avión nuevo. Pero cuando su hermana Abi quiere jugar, Tito dice: «¡Es mío!». Y entonces... ¡crac!'),
      ages: tx('De 3 a 7 años'),
      cover: 'e60e65_2f6e8996055e4d18a30252d771c2f0a7~mv2.jpg',
      ready: true,
      downloads: [
        { kind: 'libro', title: tx('El libro completo'), detail: tx('32 páginas a todo color, para leer en el celular o imprimir'), forWho: 'familia',
          url: `${FILES}e60e65_bd189b33ac944b40b2ddb21fd7854646.pdf`, sizeMb: 9 },
        { kind: 'colorear', title: tx('Libro para colorear'), detail: tx('14 páginas para imprimir en hoja A4'), forWho: 'familia',
          url: `${FILES}e60e65_f56df471c13b4953b8a9be75fdbd5ce6.pdf`, sizeMb: 9 },
        { kind: 'clase', title: tx('Material para la clase de niños'), detail: tx('Lección de 45 minutos con juegos, manualidad y nota para casa'), forWho: 'maestro',
          url: `${FILES}e60e65_a6c91ed5131e49de88b04ffa2f0f0478.pdf`, sizeMb: 1.5 },
        { kind: 'presentacion', title: tx('Presentación para la pantalla'), detail: tx('38 diapositivas para el televisor o el proyector'), forWho: 'maestro',
          url: `${FILES}e60e65_58d85b4605b74f739a80e711332d861b.pdf`, sizeMb: 11 },
      ],
    },
    { id: 'verdad', title: tx('La verdad de Tito'), lesson: tx('Decir la verdad'), blurb: tx('Tito rompe la maceta de Mamá. ¿Dirá la verdad?'),
      ages: tx('De 3 a 7 años'), cover: 'e60e65_b5fc708ca46845f39c5b9a620e4232ae~mv2.png', ready: false, downloads: [] },
    { id: 'tormenta', title: tx('La noche de la tormenta'), lesson: tx('Confiar en Dios'), blurb: tx('Truenos y relámpagos... ¡y Dios nos cuida!'),
      ages: tx('De 3 a 7 años'), cover: 'e60e65_86299ef14081490a84f7b79c5492a370~mv2.png', ready: false, downloads: [] },
    { id: 'vecino', title: tx('El vecino nuevo'), lesson: tx('Ser buen amigo'), blurb: tx('Un nene nuevo llega al barrio. ¿Quién será su amigo?'),
      ages: tx('De 3 a 7 años'), cover: 'e60e65_c8ae8482711646bea0ac749f1a74756c~mv2.png', ready: false, downloads: [] },
  ];
}

/** Los libros listos primero; los que vienen, después. */
export function readyFirst(list: KidsBook[]): KidsBook[] {
  return [...list.filter((b) => b.ready), ...list.filter((b) => !b.ready)];
}

/** Lo que ve cada uno: la familia ve lo de la familia; el maestro y los líderes ven todo. */
export function downloadsFor(book: KidsBook, teacher: boolean): KidsDownload[] {
  return teacher ? book.downloads : book.downloads.filter((d) => d.forWho === 'familia');
}

export const KIND_ICON: Record<KidsDownloadKind, 'book-open' | 'edit-3' | 'clipboard' | 'monitor'> = {
  libro: 'book-open', colorear: 'edit-3', clase: 'clipboard', presentacion: 'monitor',
};
