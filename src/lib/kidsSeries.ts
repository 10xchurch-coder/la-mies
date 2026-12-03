// Los 52 libros de Abi y Tito, por trimestre. Del 5 al 52 todavía no salieron: ya tienen la clase lista en la web.
// Archivo armado a partir de public/abi-y-tito/libros.json (la misma lista que usa la web de la iglesia).

import { tx } from './i18n';

export type KidsQuarter = { id: number; name: string; color: string; from: number; to: number };
export type KidsUpcoming = { n: number; quarter: number; title: string; lesson: string };

export const KIDS_SITE = 'https://www.iglesiavictoria.com/';
/** La página del libro en la web: la clase completa y el botón para ayudar a producirlo. */
export const upcomingPage = (n: number) => `${KIDS_SITE}libro.html?n=${n}`;
/** La tapa del libro (ya tiene el título). small = la versión chica para la grilla. */
export const upcomingCover = (n: number, small = false) =>
  `https://10xchurch-coder.github.io/la-mies/abi-y-tito/tapas/${n}${small ? '-s' : ''}.jpg`;
/** La página para donar, con el libro ya marcado (o sin nada marcado). */
export const donatePage = (n?: number) => `${KIDS_SITE}donar.html${n ? `?libros=${n}` : ''}`;

export function kidsQuarters(): KidsQuarter[] {
  return [
    { id: 1, name: tx('En casa y con amigos'), color: '#E2542C', from: 1, to: 13 },
    { id: 2, name: tx('Conocer a Dios y a Jesús'), color: '#1F78B4', from: 14, to: 26 },
    { id: 3, name: tx('Con Jesús y los héroes de la Biblia'), color: '#7A4FB0', from: 27, to: 39 },
    { id: 4, name: tx('La iglesia y el mundo'), color: '#2E8B57', from: 40, to: 52 },
  ];
}

export function kidsUpcoming(): KidsUpcoming[] {
  return [
    { n: 5, quarter: 1, title: tx('¡Gracias, Dios!'), lesson: tx('Ser agradecido') },
    { n: 6, quarter: 1, title: tx('¡A la primera, Tito!'), lesson: tx('Obedecer enseguida') },
    { n: 7, quarter: 1, title: tx('Las semillas de Abuela'), lesson: tx('Esperar con paciencia') },
    { n: 8, quarter: 1, title: tx('El castillo roto'), lesson: tx('Perdonar') },
    { n: 9, quarter: 1, title: tx('El primer día de Abi'), lesson: tx('Ser valiente') },
    { n: 10, quarter: 1, title: tx('Ayudantes de Papá'), lesson: tx('Servir a otros') },
    { n: 11, quarter: 1, title: tx('Palabras de miel'), lesson: tx('Palabras amables') },
    { n: 12, quarter: 1, title: tx('La alcancía de Tito'), lesson: tx('Dar con alegría') },
    { n: 13, quarter: 1, title: tx('Todos miran a Luz'), lesson: tx('No tener celos') },
    { n: 14, quarter: 2, title: tx('Dios me hizo así'), lesson: tx('Dios me hizo y me ama') },
    { n: 15, quarter: 2, title: tx('Abi habla con Dios'), lesson: tx('Orar siempre') },
    { n: 16, quarter: 2, title: tx('Tito quiere crecer'), lesson: tx('Amar la Palabra de Dios') },
    { n: 17, quarter: 2, title: tx('¡Vení a ver!'), lesson: tx('Contar de Jesús') },
    { n: 18, quarter: 2, title: tx('¿Dónde está Chispa?'), lesson: tx('Jesús busca al perdido') },
    { n: 19, quarter: 2, title: tx('La pregunta de Mateo'), lesson: tx('Jesús murió y resucitó por mí') },
    { n: 20, quarter: 2, title: tx('La casa sobre la roca'), lesson: tx('Escuchar y hacer la Palabra') },
    { n: 21, quarter: 2, title: tx('Dios me ve'), lesson: tx('Dios ve y cuida') },
    { n: 22, quarter: 2, title: tx('Los cuervos del almuerzo'), lesson: tx('Dios provee') },
    { n: 23, quarter: 2, title: tx('¡El mar se abrió!'), lesson: tx('Dios es poderoso') },
    { n: 24, quarter: 2, title: tx('El arcoíris de la promesa'), lesson: tx('Dios es fiel') },
    { n: 25, quarter: 2, title: tx('Nada me falta'), lesson: tx('Dios es mi pastor') },
    { n: 26, quarter: 2, title: tx('Jesús quiere a los chicos'), lesson: tx('Jesús tiene tiempo para mí') },
    { n: 27, quarter: 3, title: tx('Zaqueo se subió al árbol'), lesson: tx('Cambiar y devolver') },
    { n: 28, quarter: 3, title: tx('Los cuatro amigos'), lesson: tx('Llevar amigos a Jesús') },
    { n: 29, quarter: 3, title: tx('¡Jesús, ayudame!'), lesson: tx('Clamar a Jesús sin rendirse') },
    { n: 30, quarter: 3, title: tx('Los ojos en Jesús'), lesson: tx('Confiar cuando me hundo') },
    { n: 31, quarter: 3, title: tx('Demasiado ocupada'), lesson: tx('Tiempo con Jesús') },
    { n: 32, quarter: 3, title: tx('Jesús lloró'), lesson: tx('Jesús me consuela') },
    { n: 33, quarter: 3, title: tx('La tierra buena'), lesson: tx('Un corazón que escucha') },
    { n: 34, quarter: 3, title: tx('El muro de Nehemías'), lesson: tx('Trabajar bien y terminar') },
    { n: 35, quarter: 3, title: tx('No, gracias'), lesson: tx('Dominio propio') },
    { n: 36, quarter: 3, title: tx('Rut no se fue'), lesson: tx('Ser fiel a mi familia') },
    { n: 37, quarter: 3, title: tx('El rey de ocho años'), lesson: tx('Seguir a Dios desde chico') },
    { n: 38, quarter: 3, title: tx('La niña que habló de Dios'), lesson: tx('Contar de Dios siendo chico') },
    { n: 39, quarter: 3, title: tx('Gedeón y los trescientos'), lesson: tx('Dios usa a los pequeños') },
    { n: 40, quarter: 4, title: tx('Mi familia de la iglesia'), lesson: tx('Amar mi iglesia') },
    { n: 41, quarter: 4, title: tx('El bautismo de la mamá de Mateo'), lesson: tx('El bautismo') },
    { n: 42, quarter: 4, title: tx('Cantar en la sala de espera'), lesson: tx('Gozo en días difíciles') },
    { n: 43, quarter: 4, title: tx('Las agujas de Abuela'), lesson: tx('Usar mis manos para el bien') },
    { n: 44, quarter: 4, title: tx('Bernabé, el que anima'), lesson: tx('Animar a otros') },
    { n: 45, quarter: 4, title: tx('La Biblia de la abuela'), lesson: tx('La fe pasa de familia en familia') },
    { n: 46, quarter: 4, title: tx('La visita del misionero'), lesson: tx('Orar y dar para las misiones') },
    { n: 47, quarter: 4, title: tx('El jardín de Dios'), lesson: tx('Cuidar lo que Dios hizo') },
    { n: 48, quarter: 4, title: tx('Despacito con Abuela'), lesson: tx('Respetar a los mayores') },
    { n: 49, quarter: 4, title: tx('Aunque todos lo hagan'), lesson: tx('Decir que no a lo malo') },
    { n: 50, quarter: 4, title: tx('Los brazos de Moisés'), lesson: tx('Juntos es mejor') },
    { n: 51, quarter: 4, title: tx('Lo que tengo alcanza'), lesson: tx('Estar contento') },
    { n: 52, quarter: 4, title: tx('Para siempre con Jesús'), lesson: tx('Jesús prepara un lugar') },
  ];
}
