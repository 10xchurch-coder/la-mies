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
  /** La página del libro en la web de la iglesia, con todo su material. */
  page?: string;
  ready: boolean;
  downloads: KidsDownload[];
};

/** Una imagen de Wix al tamaño que se pide, para no bajar la foto entera. */
export function wixImage(id: string, w: number, h: number): string {
  const ext = id.split('.').pop() ?? 'jpg';
  return MEDIA + id + '/v1/fill/w_' + w + ',h_' + h + ',al_c,q_80,enc_auto/tapa.' + (ext === 'png' ? 'png' : 'jpg');
}

export const KIDS_PAGE = 'https://www.iglesiavictoria.com/libros';
const SITE = 'https://www.iglesiavictoria.com/';

/** Adelanto del video animado de unos 6 minutos (próximamente). Se abre en el navegador del teléfono. */
export const KIDS_TRAILER = {
  video: 'https://d2ol7oe51mr4n9.cloudfront.net/user_3MOp2KrVxlULBbdqXUEM1sjRuXl/3a308c56-bc11-433d-9cf9-ca5366d731ee.mp4',
  poster: 'e60e65_0df4368e866e4a61ad6b09c0ff7e4ec0~mv2.jpg',
  seconds: 43,
};

export function kidsBooks(): KidsBook[] {
  return [
    {
      id: 'avion',
      title: tx('El avión de Tito'),
      lesson: tx('Compartir'),
      blurb: tx('Papá le regaló a Tito un avión nuevo. Pero cuando su hermana Abi quiere jugar, Tito dice: «¡Es mío!». Y entonces... ¡crac!'),
      ages: tx('De 3 a 7 años'),
      cover: 'e60e65_68551c4a240c461ea5165682cf305dd3~mv2.jpg',
      page: `${SITE}el-avion-de-tito.html`,
      ready: true,
      downloads: [
        { kind: 'libro', title: tx('El libro completo'), detail: tx('32 páginas a todo color, para leer en el celular o imprimir'), forWho: 'familia',
          url: `${FILES}e60e65_bd189b33ac944b40b2ddb21fd7854646.pdf`, sizeMb: 9 },
        { kind: 'colorear', title: tx('Libro para colorear'), detail: tx('14 páginas para imprimir en hoja A4'), forWho: 'familia',
          url: `${FILES}e60e65_4f892377e5934b6da0808ffe69ebf78d.pdf`, sizeMb: 9 },
        { kind: 'clase', title: tx('Material para la clase de niños'), detail: tx('Lección de 45 minutos con juegos, manualidad y nota para casa'), forWho: 'maestro',
          url: `${FILES}e60e65_a6c91ed5131e49de88b04ffa2f0f0478.pdf`, sizeMb: 1.5 },
        { kind: 'presentacion', title: tx('Presentación para la pantalla'), detail: tx('38 diapositivas para el televisor o el proyector'), forWho: 'maestro',
          url: `${FILES}e60e65_58d85b4605b74f739a80e711332d861b.pdf`, sizeMb: 11 },
      ],
    },
    {
      id: 'verdad',
      title: tx('La verdad de Tito'),
      lesson: tx('Decir la verdad'),
      blurb: tx('Un día de lluvia, Tito rompe la maceta favorita de Mamá y le echa la culpa a Chispa. ¿Va a decir la verdad?'),
      ages: tx('De 3 a 7 años'),
      cover: 'e60e65_9612f8928ffb4e16b1d82a4337dbc090~mv2.jpg',
      page: `${SITE}la-verdad-de-tito.html`,
      ready: true,
      downloads: [
        { kind: 'libro', title: tx('El libro completo'), detail: tx('32 páginas a todo color, para leer en el celular o imprimir'), forWho: 'familia',
          url: `${FILES}e60e65_3ad44aed6385403396ccf558c6eec0e9.pdf`, sizeMb: 9 },
        { kind: 'colorear', title: tx('Libro para colorear'), detail: tx('14 páginas para imprimir en hoja A4'), forWho: 'familia',
          url: `${FILES}e60e65_3c536fda1bd748ed9db90cc42c3c462f.pdf`, sizeMb: 10 },
        { kind: 'clase', title: tx('Material para la clase de niños'), detail: tx('Lección de 45 minutos con juegos, manualidad y nota para casa'), forWho: 'maestro',
          url: `${FILES}e60e65_9fcc63039f46406ab30ac946bef551f5.pdf`, sizeMb: 1.5 },
        { kind: 'presentacion', title: tx('Presentación para la pantalla'), detail: tx('42 diapositivas para el televisor o el proyector'), forWho: 'maestro',
          url: `${FILES}e60e65_36a03855e3374c228f083770201054f4.pdf`, sizeMb: 10 },
      ],
    },
    {
      id: 'tormenta',
      title: tx('La noche de la tormenta'),
      lesson: tx('Confiar en Dios'),
      blurb: tx('Papá salió esta noche. Hay truenos, relámpagos... ¡y se corta la luz! Abi dice que no le tiene miedo a nada. ¿Será verdad?'),
      ages: tx('De 3 a 7 años'),
      cover: 'e60e65_0dac73eaa4dc49c6a8f45aceecb07afb~mv2.jpg',
      page: `${SITE}la-noche-de-la-tormenta.html`,
      ready: true,
      downloads: [
        { kind: 'libro', title: tx('El libro completo'), detail: tx('32 páginas a todo color, para leer en el celular o imprimir'), forWho: 'familia',
          url: `${FILES}e60e65_26a85ba856294e318bea8b12ea118768.pdf`, sizeMb: 8 },
        { kind: 'colorear', title: tx('Libro para colorear'), detail: tx('14 páginas para imprimir en hoja A4'), forWho: 'familia',
          url: `${FILES}e60e65_690916faca454faaa1823476a0920e4f.pdf`, sizeMb: 9 },
        { kind: 'clase', title: tx('Material para la clase de niños'), detail: tx('Lección de 45 minutos con juegos, manualidad y nota para casa'), forWho: 'maestro',
          url: `${FILES}e60e65_72a12f52f437429eb1b3b5b8f771cb86.pdf`, sizeMb: 1.5 },
        { kind: 'presentacion', title: tx('Presentación para la pantalla'), detail: tx('39 diapositivas para el televisor o el proyector'), forWho: 'maestro',
          url: `${FILES}e60e65_1d8114dcae9a438aa3edd74add69e9b3.pdf`, sizeMb: 10 },
      ],
    },
    {
      id: 'vecino',
      title: tx('El vecino nuevo'),
      lesson: tx('Ser buen amigo'),
      blurb: tx('Un nene nuevo llega a la casa de al lado. Está solito y extraña a sus amigos. ¿Quién va a ser su amigo?'),
      ages: tx('De 3 a 7 años'),
      cover: 'e60e65_a278fe4e1f464f32a42db2de93f28964~mv2.jpg',
      page: `${SITE}el-vecino-nuevo.html`,
      ready: true,
      downloads: [
        { kind: 'libro', title: tx('El libro completo'), detail: tx('32 páginas a todo color, para leer en el celular o imprimir'), forWho: 'familia',
          url: `${FILES}e60e65_a2ea9d32133b424d8a5cb2915396a42f.pdf`, sizeMb: 10 },
        { kind: 'colorear', title: tx('Libro para colorear'), detail: tx('14 páginas para imprimir en hoja A4'), forWho: 'familia',
          url: `${FILES}e60e65_237a96c9ab874fd68a08a1c06d7ded4c.pdf`, sizeMb: 10 },
        { kind: 'clase', title: tx('Material para la clase de niños'), detail: tx('Lección de 45 minutos con juegos, manualidad y nota para casa'), forWho: 'maestro',
          url: `${FILES}e60e65_d108356db6ce47a5842a6029d3d68b2e.pdf`, sizeMb: 1.6 },
        { kind: 'presentacion', title: tx('Presentación para la pantalla'), detail: tx('39 diapositivas para el televisor o el proyector'), forWho: 'maestro',
          url: `${FILES}e60e65_b2c8591be35645f88ae0f163e5f843ae.pdf`, sizeMb: 10 },
      ],
    },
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
