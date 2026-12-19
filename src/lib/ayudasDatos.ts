// i18n-skip-file: cada texto ya trae su español y su inglés.
// Contenido escrito para las Ayudas de estudio (no viene de una base de datos): reyes y profetas, el tabernáculo,
// las fiestas de Israel, los milagros y las parábolas de Jesús, y la profecía de los últimos tiempos.
// Cada texto viene en español y en inglés. Las citas son "libro.capítulo.versículo" (0 = Génesis), con rango opcional "-v".
// Doctrina: bautista, dispensacional (arrebatamiento antes de la tribulación, reino milenial literal); las fiestas y la
// ley ceremonial fueron sombra de Cristo, y los creyentes no están obligados a guardarlas (Colosenses 2:16-17).
import { getLang } from '@/lib/i18n';

export type T = { es: string; en: string };
export const L = (t: T): string => (getLang() === 'en' ? t.en : t.es);
const t = (es: string, en: string): T => ({ es, en });

// ------------------------------------------------------------------ reyes y profetas
// Fechas aproximadas (a. C.), según la cronología de E. R. Thiele, muy usada por eruditos conservadores.
// Algunos reinados se superponen porque padre e hijo reinaron juntos un tiempo.
export type Rey = { name: string; nameEn: string; desde: number; hasta: number; bueno: boolean | null; ref: string; nota?: T };
export const REINO_UNIDO: Rey[] = [
  { name: 'Saúl', nameEn: 'Saul', desde: 1050, hasta: 1010, bueno: false, ref: '8.10.1' },
  { name: 'David', nameEn: 'David', desde: 1010, hasta: 970, bueno: true, ref: '9.5.4' },
  { name: 'Salomón', nameEn: 'Solomon', desde: 970, hasta: 931, bueno: null, ref: '10.11.42', nota: t('Comenzó bien, pero al final su corazón se apartó tras dioses ajenos (1 Re 11:4).', 'He began well, but in the end his heart turned after other gods (1 Ki 11:4).') },
];
export const JUDA: Rey[] = [
  { name: 'Roboam', nameEn: 'Rehoboam', desde: 931, hasta: 913, bueno: false, ref: '10.14.21' },
  { name: 'Abiam', nameEn: 'Abijam', desde: 913, hasta: 911, bueno: false, ref: '10.15.1' },
  { name: 'Asa', nameEn: 'Asa', desde: 911, hasta: 870, bueno: true, ref: '10.15.11' },
  { name: 'Josafat', nameEn: 'Jehoshaphat', desde: 872, hasta: 848, bueno: true, ref: '10.22.43' },
  { name: 'Joram', nameEn: 'Jehoram', desde: 853, hasta: 841, bueno: false, ref: '11.8.18' },
  { name: 'Ocozías', nameEn: 'Ahaziah', desde: 841, hasta: 841, bueno: false, ref: '11.8.27' },
  { name: 'Atalía', nameEn: 'Athaliah', desde: 841, hasta: 835, bueno: false, ref: '11.11.1', nota: t('La única reina que gobernó Judá: usurpó el trono.', 'The only queen to rule Judah: she seized the throne.') },
  { name: 'Joás', nameEn: 'Joash', desde: 835, hasta: 796, bueno: true, ref: '11.12.2' },
  { name: 'Amasías', nameEn: 'Amaziah', desde: 796, hasta: 767, bueno: true, ref: '11.14.3' },
  { name: 'Uzías (Azarías)', nameEn: 'Uzziah (Azariah)', desde: 792, hasta: 740, bueno: true, ref: '11.15.3' },
  { name: 'Jotam', nameEn: 'Jotham', desde: 750, hasta: 732, bueno: true, ref: '11.15.34' },
  { name: 'Acaz', nameEn: 'Ahaz', desde: 735, hasta: 715, bueno: false, ref: '11.16.2' },
  { name: 'Ezequías', nameEn: 'Hezekiah', desde: 715, hasta: 686, bueno: true, ref: '11.18.3' },
  { name: 'Manasés', nameEn: 'Manasseh', desde: 697, hasta: 642, bueno: false, ref: '11.21.2', nota: t('El peor rey de Judá, pero al final se humilló y Dios lo perdonó (2 Cr 33:12-13).', "Judah's worst king, but in the end he humbled himself and God forgave him (2 Chr 33:12-13).") },
  { name: 'Amón', nameEn: 'Amon', desde: 642, hasta: 640, bueno: false, ref: '11.21.20' },
  { name: 'Josías', nameEn: 'Josiah', desde: 640, hasta: 609, bueno: true, ref: '11.22.2' },
  { name: 'Joacaz', nameEn: 'Jehoahaz', desde: 609, hasta: 609, bueno: false, ref: '11.23.32' },
  { name: 'Joacim', nameEn: 'Jehoiakim', desde: 609, hasta: 598, bueno: false, ref: '11.23.37' },
  { name: 'Joaquín', nameEn: 'Jehoiachin', desde: 598, hasta: 597, bueno: false, ref: '11.24.9' },
  { name: 'Sedequías', nameEn: 'Zedekiah', desde: 597, hasta: 586, bueno: false, ref: '11.24.19', nota: t('Jerusalén cae ante Babilonia y el templo es quemado (586 a. C.).', 'Jerusalem falls to Babylon and the temple is burned (586 BC).') },
];
export const ISRAEL: Rey[] = [
  { name: 'Jeroboam', nameEn: 'Jeroboam', desde: 931, hasta: 910, bueno: false, ref: '10.14.16', nota: t('Hizo los becerros de oro en Bet-el y Dan (1 Re 12:28-29).', 'He made the golden calves at Bethel and Dan (1 Ki 12:28-29).') },
  { name: 'Nadab', nameEn: 'Nadab', desde: 910, hasta: 909, bueno: false, ref: '10.15.26' },
  { name: 'Baasa', nameEn: 'Baasha', desde: 909, hasta: 886, bueno: false, ref: '10.15.34' },
  { name: 'Ela', nameEn: 'Elah', desde: 886, hasta: 885, bueno: false, ref: '10.16.8' },
  { name: 'Zimri', nameEn: 'Zimri', desde: 885, hasta: 885, bueno: false, ref: '10.16.15', nota: t('Reinó siete días.', 'He reigned seven days.') },
  { name: 'Omri', nameEn: 'Omri', desde: 885, hasta: 874, bueno: false, ref: '10.16.25' },
  { name: 'Acab', nameEn: 'Ahab', desde: 874, hasta: 853, bueno: false, ref: '10.16.30', nota: t('Con Jezabel llevó a Israel a adorar a Baal. Elías lo enfrentó.', 'With Jezebel he led Israel to worship Baal. Elijah confronted him.') },
  { name: 'Ocozías', nameEn: 'Ahaziah', desde: 853, hasta: 852, bueno: false, ref: '10.22.52' },
  { name: 'Joram', nameEn: 'Jehoram', desde: 852, hasta: 841, bueno: false, ref: '11.3.2' },
  { name: 'Jehú', nameEn: 'Jehu', desde: 841, hasta: 814, bueno: null, ref: '11.10.30', nota: t('Acabó con el culto a Baal, pero siguió con los becerros de Jeroboam (2 Re 10:28-31).', "He wiped out Baal worship, but kept Jeroboam's calves (2 Ki 10:28-31).") },
  { name: 'Joacaz', nameEn: 'Jehoahaz', desde: 814, hasta: 798, bueno: false, ref: '11.13.2' },
  { name: 'Joás', nameEn: 'Jehoash', desde: 798, hasta: 782, bueno: false, ref: '11.13.11' },
  { name: 'Jeroboam II', nameEn: 'Jeroboam II', desde: 793, hasta: 753, bueno: false, ref: '11.14.24' },
  { name: 'Zacarías', nameEn: 'Zachariah', desde: 753, hasta: 752, bueno: false, ref: '11.15.9', nota: t('Seis meses.', 'Six months.') },
  { name: 'Salum', nameEn: 'Shallum', desde: 752, hasta: 752, bueno: false, ref: '11.15.13', nota: t('Un mes.', 'One month.') },
  { name: 'Manahem', nameEn: 'Menahem', desde: 752, hasta: 742, bueno: false, ref: '11.15.18' },
  { name: 'Pekaía', nameEn: 'Pekahiah', desde: 742, hasta: 740, bueno: false, ref: '11.15.24' },
  { name: 'Peka', nameEn: 'Pekah', desde: 752, hasta: 732, bueno: false, ref: '11.15.28' },
  { name: 'Oseas', nameEn: 'Hoshea', desde: 732, hasta: 722, bueno: false, ref: '11.17.2', nota: t('Asiria conquista Samaria y lleva cautivo a Israel (722 a. C.).', 'Assyria conquers Samaria and carries Israel into captivity (722 BC).') },
];
export type Profeta = { name: string; nameEn: string; desde: number; hasta: number; a: 'israel' | 'juda' | 'naciones' | 'exilio' | 'regreso'; ref: string; libro: boolean; nota: T };
export const PROFETAS: Profeta[] = [
  { name: 'Elías', nameEn: 'Elijah', desde: 875, hasta: 848, a: 'israel', ref: '10.17.1', libro: false, nota: t('Enfrentó a Acab y a los profetas de Baal en el monte Carmelo.', 'He confronted Ahab and the prophets of Baal on Mount Carmel.') },
  { name: 'Eliseo', nameEn: 'Elisha', desde: 848, hasta: 797, a: 'israel', ref: '11.2.9', libro: false, nota: t('Recibió una doble porción del espíritu de Elías; muchos milagros.', "He received a double portion of Elijah's spirit; many miracles.") } as Profeta,
  { name: 'Abdías', nameEn: 'Obadiah', desde: 845, hasta: 840, a: 'naciones', ref: '30.1.1', libro: true, nota: t('Juicio sobre Edom. La fecha es incierta (algunos la ponen cerca del 586 a. C.).', 'Judgment on Edom. The date is uncertain (some place it near 586 BC).') },
  { name: 'Joel', nameEn: 'Joel', desde: 835, hasta: 830, a: 'juda', ref: '28.1.1', libro: true, nota: t('El día de Jehová y el derramamiento del Espíritu (Hch 2:16-21). Fecha incierta.', 'The day of the LORD and the outpouring of the Spirit (Acts 2:16-21). Date uncertain.') },
  { name: 'Jonás', nameEn: 'Jonah', desde: 785, hasta: 760, a: 'naciones', ref: '31.1.2', libro: true, nota: t('Enviado a Nínive, la capital de Asiria, que se arrepintió.', 'Sent to Nineveh, capital of Assyria, which repented.') },
  { name: 'Amós', nameEn: 'Amos', desde: 760, hasta: 755, a: 'israel', ref: '29.1.1', libro: true, nota: t('Un pastor de Tecoa que denunció la injusticia en Israel.', 'A shepherd from Tekoa who denounced injustice in Israel.') },
  { name: 'Oseas', nameEn: 'Hosea', desde: 755, hasta: 715, a: 'israel', ref: '27.1.1', libro: true, nota: t('Su matrimonio con una esposa infiel muestra el amor fiel de Dios.', "His marriage to an unfaithful wife pictures God's faithful love.") },
  { name: 'Isaías', nameEn: 'Isaiah', desde: 740, hasta: 681, a: 'juda', ref: '22.1.1', libro: true, nota: t('El profeta del Mesías: el nacimiento virginal (7:14) y el Siervo sufriente (53).', 'The prophet of the Messiah: the virgin birth (7:14) and the suffering Servant (53).') },
  { name: 'Miqueas', nameEn: 'Micah', desde: 735, hasta: 700, a: 'juda', ref: '32.1.1', libro: true, nota: t('Anunció que el Mesías nacería en Belén (5:2).', 'He foretold the Messiah would be born in Bethlehem (5:2).') },
  { name: 'Nahúm', nameEn: 'Nahum', desde: 650, hasta: 640, a: 'naciones', ref: '33.1.1', libro: true, nota: t('La caída de Nínive.', 'The fall of Nineveh.') },
  { name: 'Sofonías', nameEn: 'Zephaniah', desde: 635, hasta: 625, a: 'juda', ref: '35.1.1', libro: true, nota: t('El día de Jehová, en los días de Josías.', 'The day of the LORD, in the days of Josiah.') },
  { name: 'Jeremías', nameEn: 'Jeremiah', desde: 627, hasta: 580, a: 'juda', ref: '23.1.1', libro: true, nota: t('"El profeta llorón": anunció la caída de Jerusalén y el nuevo pacto (31:31).', '"The weeping prophet": he foretold the fall of Jerusalem and the new covenant (31:31).') },
  { name: 'Habacuc', nameEn: 'Habakkuk', desde: 609, hasta: 598, a: 'juda', ref: '34.1.1', libro: true, nota: t('"El justo por su fe vivirá" (2:4).', '"The just shall live by his faith" (2:4).') },
  { name: 'Daniel', nameEn: 'Daniel', desde: 605, hasta: 536, a: 'exilio', ref: '26.1.6', libro: true, nota: t('En Babilonia: los imperios del mundo y las 70 semanas (cap. 9).', 'In Babylon: the world empires and the 70 weeks (ch. 9).') },
  { name: 'Ezequiel', nameEn: 'Ezekiel', desde: 593, hasta: 571, a: 'exilio', ref: '25.1.3', libro: true, nota: t('Sacerdote entre los cautivos: el valle de los huesos secos (cap. 37).', 'A priest among the captives: the valley of dry bones (ch. 37).') },
  { name: 'Hageo', nameEn: 'Haggai', desde: 520, hasta: 520, a: 'regreso', ref: '36.1.1', libro: true, nota: t('Animó a reconstruir el templo.', 'He urged the rebuilding of the temple.') },
  { name: 'Zacarías', nameEn: 'Zechariah', desde: 520, hasta: 518, a: 'regreso', ref: '37.1.1', libro: true, nota: t('El Rey que entra humilde en un asno (9:9) y el traspasado (12:10).', 'The King riding humbly on an ass (9:9) and the one pierced (12:10).') },
  { name: 'Malaquías', nameEn: 'Malachi', desde: 435, hasta: 425, a: 'regreso', ref: '38.1.1', libro: true, nota: t('El último profeta del Antiguo Testamento; anuncia al mensajero (Juan el Bautista).', 'The last Old Testament prophet; he announces the messenger (John the Baptist).') },
];

// ------------------------------------------------------------------ el tabernáculo (Éxodo 25–40)
// x, y, w, h: posición en un plano de 100 × 50 codos (este a la derecha: la puerta mira al oriente).
export type Pieza = { key: string; name: T; ref: string; x: number; y: number; w: number; h: number; color: string; que: T; cristo: T; cristoRef: string };
export const TABERNACULO: Pieza[] = [
  { key: 'puerta', name: t('La puerta', 'The gate'), ref: '1.27.16', x: 95, y: 15, w: 5, h: 20, color: '#1F5FA8',
    que: t('Una sola entrada, de 20 codos, con cortinas de azul, púrpura, carmesí y lino.', 'A single entrance, 20 cubits wide, of blue, purple, scarlet and fine linen.'),
    cristo: t('Hay un solo camino a Dios: Cristo. "Yo soy la puerta: el que por mí entrare, será salvo."', 'There is only one way to God: Christ. "I am the door: by me if any man enter in, he shall be saved."'), cristoRef: '42.10.9' },
  { key: 'altar', name: t('El altar de bronce', 'The bronze altar'), ref: '1.27.1-8', x: 76, y: 20, w: 9, h: 10, color: '#B5651D',
    que: t('Lo primero al entrar: allí se ofrecían los sacrificios por el pecado.', 'The first thing inside: the sacrifices for sin were offered there.'),
    cristo: t('La cruz. Sin derramamiento de sangre no hay perdón; Cristo es el Cordero que quita el pecado del mundo.', 'The cross. Without shedding of blood there is no remission; Christ is the Lamb who takes away the sin of the world.'), cristoRef: '57.9.22' },
  { key: 'fuente', name: t('La fuente de bronce', 'The bronze laver'), ref: '1.30.17-21', x: 64, y: 21, w: 6, h: 8, color: '#5B8FA8',
    que: t('Los sacerdotes se lavaban las manos y los pies antes de servir.', 'The priests washed their hands and feet before serving.'),
    cristo: t('El creyente ya limpio por la sangre necesita la limpieza diaria por la Palabra para servir (no es para ser salvo).', 'The believer, already cleansed by the blood, needs daily washing by the Word in order to serve (not in order to be saved).'), cristoRef: '48.5.26' },
  { key: 'candelero', name: t('El candelero de oro', 'The golden lampstand'), ref: '1.25.31-40', x: 34, y: 33, w: 6, h: 6, color: '#C9A227',
    que: t('En el Lugar Santo, al sur: siete lámparas de aceite, de oro puro, que nunca se apagaban.', 'In the Holy Place, on the south: seven oil lamps of pure gold that never went out.'),
    cristo: t('Cristo es la luz del mundo; por el Espíritu (el aceite) los creyentes alumbran.', 'Christ is the light of the world; by the Spirit (the oil) believers shine.'), cristoRef: '42.8.12' },
  { key: 'mesa', name: t('La mesa de los panes', 'The table of showbread'), ref: '1.25.23-30', x: 34, y: 11, w: 6, h: 6, color: '#C9A227',
    que: t('Al norte: doce panes, uno por cada tribu, siempre delante de Dios.', 'On the north: twelve loaves, one for each tribe, always before God.'),
    cristo: t('Cristo es el pan de vida: el que viene a Él nunca tendrá hambre.', 'Christ is the bread of life: he that cometh to him shall never hunger.'), cristoRef: '42.6.35' },
  { key: 'incienso', name: t('El altar del incienso', 'The altar of incense'), ref: '1.30.1-10', x: 27, y: 22, w: 4, h: 6, color: '#C9A227',
    que: t('Delante del velo: cada mañana y tarde subía el incienso.', 'Before the veil: incense rose up every morning and evening.'),
    cristo: t('Cristo vive para interceder por nosotros; nuestras oraciones suben a Dios por medio de Él.', 'Christ ever lives to make intercession for us; our prayers rise to God through him.'), cristoRef: '57.7.25' },
  { key: 'velo', name: t('El velo', 'The veil'), ref: '1.26.31-33', x: 22, y: 10, w: 1.5, h: 30, color: '#7C2D3A',
    que: t('Separaba el Lugar Santo del Lugar Santísimo. Solo el sumo sacerdote pasaba, una vez al año, con sangre.', 'It divided the Holy Place from the Most Holy. Only the high priest passed, once a year, with blood.'),
    cristo: t('Cuando Cristo murió, el velo del templo se rasgó de arriba abajo: el camino a Dios quedó abierto por su carne.', 'When Christ died, the veil of the temple was rent from top to bottom: the way to God was opened through his flesh.'), cristoRef: '57.10.19-20' },
  { key: 'arca', name: t('El arca y el propiciatorio', 'The ark and the mercy seat'), ref: '1.25.10-22', x: 13, y: 21, w: 6, h: 8, color: '#C9A227',
    que: t('En el Lugar Santísimo: el arca con las tablas de la ley; encima, el propiciatorio con dos querubines. Allí Dios se encontraba con su pueblo.', 'In the Most Holy Place: the ark with the tablets of the law; on top, the mercy seat with two cherubim. There God met with his people.'),
    cristo: t('Cristo es nuestra propiciación: su sangre cubre la ley quebrantada y satisface la justicia de Dios.', 'Christ is our propitiation: his blood covers the broken law and satisfies the justice of God.'), cristoRef: '44.3.25' },
];
export const TEMPLO: T = t(
  'El templo de Salomón (1 Reyes 6–7) siguió el mismo plano que el tabernáculo, pero el doble de grande y de piedra: 60 codos de largo, 20 de ancho y 30 de alto (1 Re 6:2). Tenía diez candeleros, diez mesas y un gran "mar" de bronce en lugar de la fuente. Fue destruido por Babilonia (586 a. C.), reconstruido por Zorobabel y ampliado por Herodes; ese es el templo que conoció Jesús, destruido por Roma en el año 70.',
  "Solomon's temple (1 Kings 6–7) followed the same plan as the tabernacle, but twice the size and of stone: 60 cubits long, 20 wide and 30 high (1 Ki 6:2). It had ten lampstands, ten tables and a great bronze \"sea\" instead of the laver. It was destroyed by Babylon (586 BC), rebuilt by Zerubbabel and enlarged by Herod; that is the temple Jesus knew, destroyed by Rome in AD 70.");

// ------------------------------------------------------------------ las fiestas de Israel (Levítico 23)
export type Fiesta = { name: T; fecha: T; mes: number; ref: string; que: T; cristo: T; cristoRef: string; cumplida: boolean };
export const FIESTAS: Fiesta[] = [
  { name: t('La Pascua', 'Passover'), fecha: t('14 de Nisán (marzo-abril)', 'Nisan 14 (March-April)'), mes: 1, ref: '2.23.5', cumplida: true,
    que: t('Recordaba la noche en que la sangre del cordero en las puertas libró a Israel en Egipto.', 'It remembered the night when the blood of the lamb on the doors delivered Israel in Egypt.'),
    cristo: t('Cristo murió en la Pascua: Él es nuestro Cordero pascual.', 'Christ died at Passover: he is our passover Lamb.'), cristoRef: '45.5.7' },
  { name: t('Los panes sin levadura', 'Unleavened Bread'), fecha: t('15 al 21 de Nisán', 'Nisan 15-21'), mes: 1, ref: '2.23.6', cumplida: true,
    que: t('Siete días sin levadura (figura del pecado).', 'Seven days without leaven (a picture of sin).'),
    cristo: t('Cristo, sin pecado, fue sepultado; y el creyente es llamado a vivir en sinceridad y verdad.', 'Christ, without sin, was buried; and the believer is called to live in sincerity and truth.'), cristoRef: '45.5.8' },
  { name: t('Las primicias', 'Firstfruits'), fecha: t('El día después del sábado de la Pascua', 'The day after the Passover sabbath'), mes: 1, ref: '2.23.10-11', cumplida: true,
    que: t('Se ofrecía a Dios la primera gavilla de la cosecha.', 'The first sheaf of the harvest was offered to God.'),
    cristo: t('Cristo resucitó ese domingo: Él es las primicias de los que durmieron.', 'Christ rose that Sunday: he is the firstfruits of them that slept.'), cristoRef: '45.15.20' },
  { name: t('Pentecostés (las semanas)', 'Pentecost (Weeks)'), fecha: t('50 días después (mayo-junio)', '50 days later (May-June)'), mes: 3, ref: '2.23.15-16', cumplida: true,
    que: t('Fiesta de la cosecha del trigo, con dos panes.', 'The feast of the wheat harvest, with two loaves.'),
    cristo: t('El Espíritu Santo descendió y nació la iglesia: judíos y gentiles en un cuerpo.', 'The Holy Spirit came down and the church was born: Jews and Gentiles in one body.'), cristoRef: '43.2.1-4' },
  { name: t('Las trompetas', 'Trumpets'), fecha: t('1 de Tisri (septiembre-octubre)', 'Tishri 1 (September-October)'), mes: 7, ref: '2.23.24', cumplida: false,
    que: t('Un día de sonar las trompetas para reunir al pueblo.', 'A day of blowing trumpets to gather the people.'),
    cristo: t('Señala la trompeta de Dios: el arrebatamiento de la iglesia y la reunión de Israel.', "It points to the trump of God: the rapture of the church and the regathering of Israel."), cristoRef: '51.4.16-17' },
  { name: t('El día de la expiación', 'The Day of Atonement'), fecha: t('10 de Tisri', 'Tishri 10'), mes: 7, ref: '2.23.27', cumplida: false,
    que: t('El sumo sacerdote entraba al Lugar Santísimo con sangre por los pecados del pueblo.', 'The high priest entered the Most Holy Place with blood for the sins of the people.'),
    cristo: t('Cristo entró una vez para siempre con su propia sangre. Israel lo reconocerá cuando vuelva: "mirarán a mí, a quien traspasaron".', 'Christ entered once for all with his own blood. Israel will recognize him when he returns: "they shall look upon me whom they have pierced".'), cristoRef: '37.12.10' },
  { name: t('Los tabernáculos', 'Tabernacles'), fecha: t('15 al 21 de Tisri', 'Tishri 15-21'), mes: 7, ref: '2.23.34', cumplida: false,
    que: t('Vivían siete días en enramadas, recordando el desierto y celebrando la cosecha.', 'They lived seven days in booths, remembering the wilderness and celebrating the harvest.'),
    cristo: t('Señala el reino de Cristo en la tierra, cuando las naciones subirán a adorar al Rey.', 'It points to the kingdom of Christ on earth, when the nations will go up to worship the King.'), cristoRef: '37.14.16' },
];
export const FIESTAS_NOTA: T = t(
  'Las fiestas eran "sombra de lo que ha de venir; pero el cuerpo es de Cristo" (Col 2:16-17). Los creyentes no estamos obligados a guardarlas: estudiarlas nos ayuda a ver a Cristo, no a volver a la ley.',
  'The feasts were "a shadow of things to come; but the body is of Christ" (Col 2:16-17). Believers are not required to keep them: studying them helps us see Christ, not go back to the law.');

// ------------------------------------------------------------------ milagros y parábolas de Jesús
export type Item = { name: T; ref: string; cat: string; nota?: T };
export const MILAGROS_CAT: Record<string, T> = {
  naturaleza: t('Sobre la naturaleza', 'Over nature'), sanidad: t('Sanidades', 'Healings'),
  demonios: t('Sobre los demonios', 'Over demons'), muerte: t('Sobre la muerte', 'Over death'),
};
export const MILAGROS: Item[] = [
  { name: t('El agua convertida en vino', 'Water turned into wine'), ref: '42.2.1-11', cat: 'naturaleza', nota: t('Su primera señal, en Caná.', 'His first sign, at Cana.') },
  { name: t('El hijo del oficial del rey', "The nobleman's son"), ref: '42.4.46-54', cat: 'sanidad' },
  { name: t('La primera pesca milagrosa', 'The first miraculous catch'), ref: '41.5.1-11', cat: 'naturaleza' },
  { name: t('El endemoniado en la sinagoga', 'The demoniac in the synagogue'), ref: '40.1.21-28', cat: 'demonios' },
  { name: t('La suegra de Pedro', "Peter's mother-in-law"), ref: '40.1.29-31', cat: 'sanidad' },
  { name: t('Un leproso', 'A leper'), ref: '40.1.40-45', cat: 'sanidad' },
  { name: t('El paralítico bajado por el techo', 'The paralytic let down through the roof'), ref: '40.2.1-12', cat: 'sanidad' },
  { name: t('El paralítico de Betesda', 'The paralytic at Bethesda'), ref: '42.5.1-9', cat: 'sanidad' },
  { name: t('El hombre de la mano seca', 'The man with the withered hand'), ref: '40.3.1-6', cat: 'sanidad' },
  { name: t('El siervo del centurión', "The centurion's servant"), ref: '41.7.1-10', cat: 'sanidad' },
  { name: t('El hijo de la viuda de Naín', 'The widow of Nain’s son'), ref: '41.7.11-17', cat: 'muerte' },
  { name: t('Calma la tempestad', 'He calms the storm'), ref: '40.4.35-41', cat: 'naturaleza' },
  { name: t('El endemoniado gadareno', 'The Gadarene demoniac'), ref: '40.5.1-20', cat: 'demonios' },
  { name: t('La mujer con flujo de sangre', 'The woman with the issue of blood'), ref: '40.5.25-34', cat: 'sanidad' },
  { name: t('La hija de Jairo', "Jairus' daughter"), ref: '40.5.21-43', cat: 'muerte' },
  { name: t('Dos ciegos', 'Two blind men'), ref: '39.9.27-31', cat: 'sanidad' },
  { name: t('Un mudo endemoniado', 'A dumb man possessed'), ref: '39.9.32-34', cat: 'demonios' },
  { name: t('Alimenta a cinco mil', 'Feeding the five thousand'), ref: '42.6.1-14', cat: 'naturaleza', nota: t('El único milagro que está en los cuatro evangelios.', 'The only miracle in all four Gospels.') },
  { name: t('Camina sobre el mar', 'Walking on the sea'), ref: '39.14.22-33', cat: 'naturaleza' },
  { name: t('La hija de la mujer cananea', "The Canaanite woman's daughter"), ref: '39.15.21-28', cat: 'demonios' },
  { name: t('El sordo y tartamudo', 'The deaf man with a speech impediment'), ref: '40.7.31-37', cat: 'sanidad' },
  { name: t('Alimenta a cuatro mil', 'Feeding the four thousand'), ref: '40.8.1-9', cat: 'naturaleza' },
  { name: t('El ciego de Betsaida', 'The blind man of Bethsaida'), ref: '40.8.22-26', cat: 'sanidad' },
  { name: t('El muchacho endemoniado', 'The demon-possessed boy'), ref: '40.9.14-29', cat: 'demonios' },
  { name: t('La moneda en la boca del pez', 'The coin in the fish’s mouth'), ref: '39.17.24-27', cat: 'naturaleza' },
  { name: t('El ciego de nacimiento', 'The man born blind'), ref: '42.9.1-7', cat: 'sanidad' },
  { name: t('La mujer encorvada', 'The woman bent over'), ref: '41.13.10-17', cat: 'sanidad' },
  { name: t('El hombre hidrópico', 'The man with dropsy'), ref: '41.14.1-6', cat: 'sanidad' },
  { name: t('La resurrección de Lázaro', 'The raising of Lazarus'), ref: '42.11.1-44', cat: 'muerte' },
  { name: t('Los diez leprosos', 'The ten lepers'), ref: '41.17.11-19', cat: 'sanidad' },
  { name: t('El ciego Bartimeo', 'Blind Bartimaeus'), ref: '40.10.46-52', cat: 'sanidad' },
  { name: t('La higuera que se secó', 'The withered fig tree'), ref: '40.11.12-14', cat: 'naturaleza' },
  { name: t('La oreja de Malco', "Malchus' ear"), ref: '41.22.50-51', cat: 'sanidad' },
  { name: t('La segunda pesca milagrosa', 'The second miraculous catch'), ref: '42.21.1-11', cat: 'naturaleza', nota: t('Después de su resurrección.', 'After his resurrection.') },
];
export const MILAGROS_NOTA: T = t(
  'El milagro más grande es su propia resurrección (1 Co 15:3-4). Juan escribió estas señales "para que creáis que Jesús es el Cristo, el Hijo de Dios" (Jn 20:30-31).',
  'The greatest miracle is his own resurrection (1 Cor 15:3-4). John wrote these signs "that ye might believe that Jesus is the Christ, the Son of God" (John 20:30-31).');
export const PARABOLAS_CAT: Record<string, T> = {
  reino: t('El reino de los cielos', 'The kingdom of heaven'), perdidos: t('Lo perdido y la gracia', 'The lost and grace'),
  vida: t('Cómo vivir', 'How to live'), venida: t('Velar: su venida y el juicio', 'Watch: his coming and judgment'),
};
export const PARABOLAS: Item[] = [
  { name: t('El sembrador', 'The sower'), ref: '39.13.3-23', cat: 'reino' },
  { name: t('El trigo y la cizaña', 'The wheat and the tares'), ref: '39.13.24-30', cat: 'reino' },
  { name: t('El grano de mostaza', 'The mustard seed'), ref: '39.13.31-32', cat: 'reino' },
  { name: t('La levadura', 'The leaven'), ref: '39.13.33', cat: 'reino' },
  { name: t('El tesoro escondido', 'The hidden treasure'), ref: '39.13.44', cat: 'reino' },
  { name: t('La perla de gran precio', 'The pearl of great price'), ref: '39.13.45-46', cat: 'reino' },
  { name: t('La red', 'The net'), ref: '39.13.47-50', cat: 'reino' },
  { name: t('La semilla que crece sola', 'The seed growing secretly'), ref: '40.4.26-29', cat: 'reino' },
  { name: t('Los obreros de la viña', 'The labourers in the vineyard'), ref: '39.20.1-16', cat: 'reino' },
  { name: t('La oveja perdida', 'The lost sheep'), ref: '41.15.3-7', cat: 'perdidos' },
  { name: t('La moneda perdida', 'The lost coin'), ref: '41.15.8-10', cat: 'perdidos' },
  { name: t('El hijo pródigo', 'The prodigal son'), ref: '41.15.11-32', cat: 'perdidos' },
  { name: t('Los dos deudores', 'The two debtors'), ref: '41.7.41-43', cat: 'perdidos' },
  { name: t('El fariseo y el publicano', 'The Pharisee and the publican'), ref: '41.18.9-14', cat: 'perdidos' },
  { name: t('La gran cena', 'The great supper'), ref: '41.14.16-24', cat: 'perdidos' },
  { name: t('Las bodas del hijo del rey', "The king's son's wedding"), ref: '39.22.1-14', cat: 'perdidos' },
  { name: t('Los dos hijos', 'The two sons'), ref: '39.21.28-32', cat: 'perdidos' },
  { name: t('Los labradores malvados', 'The wicked husbandmen'), ref: '39.21.33-44', cat: 'perdidos' },
  { name: t('La casa sobre la roca', 'The house on the rock'), ref: '39.7.24-27', cat: 'vida' },
  { name: t('El buen samaritano', 'The good Samaritan'), ref: '41.10.25-37', cat: 'vida' },
  { name: t('El amigo a medianoche', 'The friend at midnight'), ref: '41.11.5-8', cat: 'vida' },
  { name: t('El rico insensato', 'The rich fool'), ref: '41.12.16-21', cat: 'vida' },
  { name: t('La higuera estéril', 'The barren fig tree'), ref: '41.13.6-9', cat: 'vida' },
  { name: t('El mayordomo infiel', 'The unjust steward'), ref: '41.16.1-13', cat: 'vida' },
  { name: t('El juez injusto', 'The unjust judge'), ref: '41.18.1-8', cat: 'vida' },
  { name: t('El siervo que no perdonó', 'The unforgiving servant'), ref: '39.18.23-35', cat: 'vida' },
  { name: t('El remiendo y los odres', 'The patch and the wineskins'), ref: '39.9.16-17', cat: 'vida' },
  { name: t('El siervo fiel y el siervo malo', 'The faithful and the evil servant'), ref: '39.24.45-51', cat: 'venida' },
  { name: t('Las diez vírgenes', 'The ten virgins'), ref: '39.25.1-13', cat: 'venida' },
  { name: t('Los talentos', 'The talents'), ref: '39.25.14-30', cat: 'venida' },
  { name: t('Las diez minas', 'The ten pounds'), ref: '41.19.11-27', cat: 'venida' },
  { name: t('El rico y Lázaro', 'The rich man and Lazarus'), ref: '41.16.19-31', cat: 'venida', nota: t('Muchos lo ven como un relato real, no una parábola: Jesús da el nombre de Lázaro. Enseña que después de la muerte no hay segunda oportunidad.', 'Many see it as a true account, not a parable: Jesus gives the name Lazarus. It teaches there is no second chance after death.') },
];

// ------------------------------------------------------------------ profecía y los últimos tiempos
export type Etapa = { key: string; name: T; when: T; ref: string; text: T; color: string };
export const ULTIMOS: Etapa[] = [
  { key: 'iglesia', name: t('La era de la iglesia', 'The church age'), when: t('Desde Pentecostés hasta hoy', 'From Pentecost until today'), ref: '43.2.1-4', color: '#00796B',
    text: t('Dios llama un pueblo para su nombre de entre todas las naciones. Nuestra tarea: predicar el evangelio a toda criatura.', 'God is calling out a people for his name from all nations. Our task: preach the gospel to every creature.') },
  { key: 'arrebatamiento', name: t('El arrebatamiento', 'The rapture'), when: t('En cualquier momento', 'At any moment'), ref: '51.4.16-17', color: '#1F5FA8',
    text: t('Cristo viene en las nubes por su iglesia: los muertos en Cristo resucitan y los vivos son arrebatados. Puede suceder hoy; nada tiene que cumplirse antes.', 'Christ comes in the clouds for his church: the dead in Christ rise and the living are caught up. It could happen today; nothing must happen first.') },
  { key: 'tribunal', name: t('El tribunal de Cristo y las bodas del Cordero', 'The judgment seat of Christ and the marriage of the Lamb'), when: t('En el cielo, durante la tribulación', 'In heaven, during the tribulation'), ref: '46.5.10', color: '#7C5CBF',
    text: t('Los creyentes reciben galardón por su servicio (no es juicio de condenación). Luego, la iglesia celebra las bodas del Cordero (Ap 19:7-9).', 'Believers are rewarded for their service (it is not a judgment of condemnation). Then the church celebrates the marriage of the Lamb (Rev 19:7-9).') },
  { key: 'tribulacion', name: t('La gran tribulación', 'The great tribulation'), when: t('7 años en la tierra', '7 years on earth'), ref: '26.9.27', color: '#A8322D',
    text: t('La semana 70 de Daniel: el anticristo hace un pacto con Israel y lo rompe a la mitad (3 años y medio). Juicios de Dios sobre la tierra (Apocalipsis 6–18).', "Daniel's 70th week: the antichrist makes a covenant with Israel and breaks it in the middle (3½ years). God's judgments on the earth (Revelation 6–18).") },
  { key: 'venida', name: t('La segunda venida', 'The second coming'), when: t('Al final de la tribulación', 'At the end of the tribulation'), ref: '65.19.11-16', color: '#C2185B',
    text: t('Cristo vuelve con poder y gloria, con sus santos, sobre el monte de los Olivos; vence al anticristo en Armagedón. Israel lo reconoce.', 'Christ returns in power and glory with his saints, upon the Mount of Olives; he defeats the antichrist at Armageddon. Israel recognizes him.') },
  { key: 'milenio', name: t('El reino milenial', 'The millennial kingdom'), when: t('1.000 años', '1,000 years'), ref: '65.20.1-6', color: '#C9A227',
    text: t('Satanás es atado y Cristo reina en la tierra desde Jerusalén con justicia y paz. Se cumplen las promesas a David y a Israel.', 'Satan is bound and Christ reigns on earth from Jerusalem in righteousness and peace. The promises to David and to Israel are fulfilled.') },
  { key: 'trono', name: t('El juicio del gran trono blanco', 'The great white throne judgment'), when: t('Después del milenio', 'After the millennium'), ref: '65.20.11-15', color: '#3F3F46',
    text: t('Los que murieron sin Cristo son juzgados según sus obras y echados al lago de fuego. Ningún salvo está en este juicio.', 'Those who died without Christ are judged according to their works and cast into the lake of fire. No saved person is in this judgment.') },
  { key: 'nuevo', name: t('Cielo nuevo y tierra nueva', 'A new heaven and a new earth'), when: t('Para siempre', 'Forever'), ref: '65.21.1-4', color: '#2F7D5B',
    text: t('Dios morará con su pueblo para siempre. No habrá más muerte, ni llanto, ni dolor.', 'God will dwell with his people forever. There will be no more death, nor sorrow, nor pain.') },
];
export const SETENTA: { name: T; anios: T; ref: string; text: T; color: string; flex: number }[] = [
  { name: t('7 semanas', '7 weeks'), anios: t('49 años', '49 years'), ref: '26.9.25', color: '#8A6D1F', flex: 7,
    text: t('Desde la orden de reconstruir Jerusalén (Artajerjes, 445 a. C., Neh 2) hasta que la ciudad fue reconstruida "en tiempos angustiosos".', 'From the command to rebuild Jerusalem (Artaxerxes, 445 BC, Neh 2) until the city was rebuilt "in troublous times".') },
  { name: t('62 semanas', '62 weeks'), anios: t('434 años', '434 years'), ref: '26.9.26', color: '#1F5FA8', flex: 62,
    text: t('Hasta el Mesías Príncipe, que "se quitará la vida, mas no por sí": Cristo murió por nosotros. En total, 69 semanas = 483 años.', 'Until Messiah the Prince, who "shall be cut off, but not for himself": Christ died for us. In all, 69 weeks = 483 years.') },
  { name: t('La pausa: la era de la iglesia', 'The gap: the church age'), anios: t('Hasta hoy', 'Until today'), ref: '44.11.25', color: '#00796B', flex: 18,
    text: t('El reloj profético de Israel se detuvo. Hasta que entre la plenitud de los gentiles (Ro 11:25).', "Israel's prophetic clock stopped. Until the fulness of the Gentiles be come in (Rom 11:25).") },
  { name: t('La semana 70', 'The 70th week'), anios: t('7 años', '7 years'), ref: '26.9.27', color: '#A8322D', flex: 7,
    text: t('La tribulación, después del arrebatamiento: el pacto del anticristo y la abominación desoladora (Mt 24:15).', 'The tribulation, after the rapture: the covenant of the antichrist and the abomination of desolation (Matt 24:15).') },
];
