// i18n-skip-file: cada texto ya trae su español y su inglés.
// El tabernáculo (Éxodo 25–40), el templo de Salomón (1 Reyes 6–7; 2 Crónicas 3–4) y el templo de Herodes (el que conoció Jesús).
// Medidas en codos (1 codo ≈ 45 cm). Donde la Biblia no da una medida, se dice, y el dibujo usa una medida razonable.
// Citas: "libro.capítulo.versículo" (0 = Génesis, 1 = Éxodo, 3 = Números, 10 = 1 Reyes, 13 = 2 Crónicas, 39 = Mateo...).
import type { T } from '@/lib/ayudasDatos';

const t = (es: string, en: string): T => ({ es, en });

// ------------------------------------------------------------------ el tabernáculo: detalle de cada pieza
export type Detalle = { medidas: T; hecho: T; mas?: T };
export const DETALLE: Record<string, Detalle> = {
  puerta: { medidas: t('20 codos de ancho y 5 de alto (9 × 2,25 m), sobre 4 columnas.', '20 cubits wide and 5 high (30 × 7.5 ft), on 4 pillars.'),
    hecho: t('Cortina de azul, púrpura, carmesí y lino torcido, "obra de recamador" (bordada).', 'A hanging of blue, purple, scarlet and fine twined linen, "wrought with needlework".'),
    mas: t('El resto del atrio era de lino blanco: 100 codos por 50 (45 × 22,5 m), con 60 columnas de bronce con capiteles y molduras de plata.', 'The rest of the court was white linen: 100 by 50 cubits (150 × 75 ft), with 60 pillars of brass with chapiters and fillets of silver.') },
  altar: { medidas: t('5 × 5 codos y 3 de alto (2,25 × 2,25 × 1,35 m).', '5 × 5 cubits and 3 high (7.5 × 7.5 × 4.5 ft).'),
    hecho: t('Madera de acacia cubierta de bronce. Un cuerno en cada esquina, un enrejado de bronce por dentro y varas para llevarlo.', 'Shittim wood overlaid with brass. A horn on each corner, a brass grate inside, and staves to carry it.'),
    mas: t('El fuego del altar no se debía apagar nunca (Levítico 6:13).', 'The fire on the altar was never to go out (Leviticus 6:13).') },
  fuente: { medidas: t('La Biblia no da sus medidas.', 'The Bible does not give its size.'),
    hecho: t('De bronce, hecha con los espejos de las mujeres que servían a la puerta (Éxodo 38:8). Tenía una base.', 'Of brass, made from the looking glasses of the women who served at the door (Exodus 38:8). It had a foot.') },
  candelero: { medidas: t('La Biblia no da su altura. Pesaba un talento de oro puro (unos 34 kg).', 'The Bible does not give its height. It weighed a talent of pure gold (about 75 lb).'),
    hecho: t('Una sola pieza de oro labrado a martillo: una caña en el medio y tres brazos a cada lado, con copas en forma de flor de almendro.', 'One piece of beaten gold: a shaft in the middle and three branches on each side, with bowls made like almond blossoms.') },
  mesa: { medidas: t('2 codos de largo, 1 de ancho y 1,5 de alto (90 × 45 × 68 cm).', '2 cubits long, 1 wide and 1.5 high (3 × 1.5 × 2.25 ft).'),
    hecho: t('Acacia cubierta de oro, con una cornisa de oro alrededor. Encima, 12 panes en dos hileras de seis, con incienso puro; se cambiaban cada sábado.', 'Shittim wood overlaid with gold, with a crown of gold round about. On it, 12 loaves in two rows of six, with pure frankincense; they were changed every sabbath.') },
  incienso: { medidas: t('1 × 1 codo y 2 de alto (45 × 45 × 90 cm).', '1 × 1 cubit and 2 high (1.5 × 1.5 × 3 ft).'),
    hecho: t('Acacia cubierta de oro puro, con cuernos y una cornisa de oro. Aarón quemaba incienso aromático cada mañana y cada tarde.', 'Shittim wood overlaid with pure gold, with horns and a crown of gold. Aaron burned sweet incense every morning and evening.') },
  velo: { medidas: t('10 codos de ancho y 10 de alto (4,5 × 4,5 m), sobre 4 columnas de acacia cubiertas de oro, en basas de plata.', '10 cubits wide and 10 high (15 × 15 ft), on 4 pillars of shittim wood overlaid with gold, on sockets of silver.'),
    hecho: t('Azul, púrpura, carmesí y lino torcido, con querubines bordados ("obra primorosa").', 'Blue, purple, scarlet and fine twined linen, with cherubims of cunning work.') },
  arca: { medidas: t('2,5 codos de largo, 1,5 de ancho y 1,5 de alto (1,1 × 0,7 × 0,7 m).', '2.5 cubits long, 1.5 wide and 1.5 high (3.75 × 2.25 × 2.25 ft).'),
    hecho: t('Acacia cubierta de oro por dentro y por fuera, con cuatro anillos y varas que nunca se sacaban. La tapa (el propiciatorio) era de oro puro, con dos querubines de oro mirándose, con las alas extendidas.', 'Shittim wood overlaid with gold within and without, with four rings and staves that were never removed. The lid (the mercy seat) was pure gold, with two cherubims of gold facing each other, wings stretched out.'),
    mas: t('Adentro: las dos tablas de la ley, una urna de oro con maná y la vara de Aarón que reverdeció (Hebreos 9:4).', 'Inside: the two tables of the covenant, a golden pot with manna and Aaron\'s rod that budded (Hebrews 9:4).') },
};

// Piezas que solo están en "Las piezas" (no son un lugar en el plano)
export type PiezaExtra = { key: string; name: T; ref: string; que: T; medidas?: T; cristo?: T; cristoRef?: string };
export const EXTRAS: PiezaExtra[] = [
  { key: 'tablas', name: t('Las tablas y las basas', 'The boards and sockets'), ref: '1.26.15-30',
    que: t('La tienda era un armazón de 48 tablas de acacia cubiertas de oro: 20 al norte, 20 al sur y 8 al oeste. Cada tabla medía 10 codos de alto y 1,5 de ancho, y se paraba en dos basas de plata (96 basas, de un talento cada una). Cinco barras por lado las unían; la del medio pasaba de punta a punta.', 'The tent was a frame of 48 boards of shittim wood overlaid with gold: 20 on the north, 20 on the south and 8 on the west. Each board was 10 cubits high and 1.5 wide, and stood in two sockets of silver (96 sockets, one talent each). Five bars per side held them; the middle bar reached from end to end.'),
    medidas: t('La tienda: 30 codos de largo, 10 de ancho y 10 de alto (13,5 × 4,5 × 4,5 m).', 'The tent: 30 cubits long, 10 wide and 10 high (45 × 15 × 15 ft).'),
    cristo: t('La plata de las basas vino del "dinero del rescate" de cada israelita (Éxodo 30:12-16; 38:25-27): la casa de Dios estaba parada sobre la redención.', 'The silver of the sockets came from the "ransom money" of every Israelite (Exodus 30:12-16; 38:25-27): God\'s house stood on redemption.'), cristoRef: '59.1.18-19' },
  { key: 'cubiertas', name: t('Las cuatro cubiertas', 'The four coverings'), ref: '1.26.1-14',
    que: t('Encima de las tablas había cuatro capas: (1) cortinas de lino con querubines bordados, lo único que se veía desde adentro; (2) cortinas de pelo de cabra; (3) pieles de carneros teñidas de rojo; (4) pieles de tejones por fuera.', 'Over the boards were four layers: (1) curtains of linen with embroidered cherubims, the only one seen from inside; (2) curtains of goats\' hair; (3) rams\' skins dyed red; (4) badgers\' skins on the outside.'),
    cristo: t('Por fuera no tenía nada de hermoso; la gloria estaba adentro. Así fue Cristo: "no hay parecer en él, ni hermosura" (Isaías 53:2).', 'From outside it had no beauty; the glory was inside. So was Christ: "he hath no form nor comeliness" (Isaiah 53:2).'), cristoRef: '22.53.2' },
  { key: 'sacerdote', name: t('El sumo sacerdote', 'The high priest'), ref: '1.28.1-43',
    que: t('Aarón llevaba: una mitra de lino con una lámina de oro que decía "SANTIDAD A JEHOVÁ"; un manto azul con campanillas de oro y granadas en el borde; el efod de oro, azul, púrpura, carmesí y lino, con dos piedras de ónice en los hombros con los nombres de las tribus; y el pectoral con 12 piedras preciosas, una por tribu, sobre el corazón.', 'Aaron wore: a linen mitre with a plate of gold engraved "HOLINESS TO THE LORD"; a blue robe with golden bells and pomegranates on the hem; the ephod of gold, blue, purple, scarlet and linen, with two onyx stones on the shoulders bearing the names of the tribes; and the breastplate with 12 precious stones, one for each tribe, over his heart.'),
    cristo: t('Cristo es nuestro gran sumo sacerdote: lleva a su pueblo sobre sus hombros y sobre su corazón, y entró una vez para siempre con su propia sangre.', 'Christ is our great high priest: he bears his people on his shoulders and on his heart, and entered once for all with his own blood.'), cristoRef: '57.4.14-16' },
];

// Las 12 piedras del pectoral (Éxodo 28:17-20, RV1960), en 4 hileras de 3. Los colores son aproximados.
export const PIEDRAS: { es: string; en: string; c: string }[] = [
  { es: 'sardio', en: 'sardius', c: '#B22222' }, { es: 'topacio', en: 'topaz', c: '#E3C14B' }, { es: 'carbunclo', en: 'carbuncle', c: '#2E8B57' },
  { es: 'esmeralda', en: 'emerald', c: '#1E9E6A' }, { es: 'zafiro', en: 'sapphire', c: '#2F4FB5' }, { es: 'diamante', en: 'diamond', c: '#E8EEF2' },
  { es: 'jacinto', en: 'ligure', c: '#D9772B' }, { es: 'ágata', en: 'agate', c: '#9A8C7A' }, { es: 'amatista', en: 'amethyst', c: '#7E4BB0' },
  { es: 'berilo', en: 'beryl', c: '#4FB3BF' }, { es: 'ónice', en: 'onyx', c: '#2B2B2B' }, { es: 'jaspe', en: 'jasper', c: '#A0522D' },
];

// ------------------------------------------------------------------ cómo se armaba (Éxodo 40)
export type Paso = { n: number; name: T; ref: string; que: T };
export const PASOS: Paso[] = [
  { n: 1, name: t('Las tablas', 'The boards'), ref: '1.40.17-18', que: t('El primer día del primer mes del segundo año después de salir de Egipto, Moisés levantó el tabernáculo: puso las basas, las tablas, las barras y las columnas.', 'On the first day of the first month of the second year after leaving Egypt, Moses reared up the tabernacle: he laid the sockets, set up the boards, the bars and the pillars.') },
  { n: 2, name: t('Las cubiertas', 'The coverings'), ref: '1.40.19', que: t('Extendió la tienda sobre el tabernáculo y puso la cubierta encima, "como Jehová había mandado a Moisés".', 'He spread abroad the tent over the tabernacle and put the covering above it, "as the LORD commanded Moses".') },
  { n: 3, name: t('El arca y el velo', 'The ark and the veil'), ref: '1.40.20-21', que: t('Puso el testimonio (las tablas de la ley) dentro del arca, el propiciatorio encima, metió el arca en el tabernáculo y colgó el velo para cubrirla.', 'He put the testimony (the tables of the law) into the ark, the mercy seat above, brought the ark into the tabernacle and set up the veil to cover it.') },
  { n: 4, name: t('La mesa', 'The table'), ref: '1.40.22-23', que: t('Puso la mesa al norte, fuera del velo, y ordenó los panes delante de Jehová.', 'He put the table on the north side, without the veil, and set the bread in order before the LORD.') },
  { n: 5, name: t('El candelero', 'The lampstand'), ref: '1.40.24-25', que: t('Puso el candelero al sur, frente a la mesa, y encendió las lámparas.', 'He put the candlestick on the south side, over against the table, and lighted the lamps.') },
  { n: 6, name: t('El altar de oro', 'The golden altar'), ref: '1.40.26-27', que: t('Puso el altar de oro delante del velo y quemó sobre él incienso aromático.', 'He put the golden altar before the veil and burnt sweet incense on it.') },
  { n: 7, name: t('La cortina de la entrada', 'The door hanging'), ref: '1.40.28', que: t('Colgó la cortina a la entrada del tabernáculo.', 'He set up the hanging at the door of the tabernacle.') },
  { n: 8, name: t('El altar de bronce', 'The brazen altar'), ref: '1.40.29', que: t('Puso el altar del holocausto a la entrada y ofreció sobre él el holocausto y la ofrenda.', 'He put the altar of burnt offering by the door and offered on it the burnt offering and the meat offering.') },
  { n: 9, name: t('La fuente', 'The laver'), ref: '1.40.30-32', que: t('Puso la fuente entre el tabernáculo y el altar, con agua, y allí se lavaban Moisés, Aarón y sus hijos.', 'He set the laver between the tent and the altar, with water, and Moses, Aaron and his sons washed there.') },
  { n: 10, name: t('El atrio', 'The court'), ref: '1.40.33', que: t('Levantó el atrio alrededor y colgó la cortina de la puerta. "Así acabó Moisés la obra."', 'He reared up the court round about and set up the hanging of the gate. "So Moses finished the work."') },
  { n: 11, name: t('La gloria de Dios', 'The glory of God'), ref: '1.40.34-38', que: t('Una nube cubrió el tabernáculo y la gloria de Jehová lo llenó. De día había una nube encima, y de noche fuego, a la vista de todo Israel.', 'A cloud covered the tent and the glory of the LORD filled the tabernacle. By day the cloud was upon it, and fire by night, in the sight of all Israel.') },
];

// ------------------------------------------------------------------ el campamento (Números 2–3)
export type Campo = { lado: 'E' | 'S' | 'O' | 'N'; tribus: { name: T; n: number }[]; bandera: T; levitas: T; levRef: string };
export const CAMPAMENTO: Campo[] = [
  { lado: 'E', bandera: t('Judá (tradición: un león)', 'Judah (tradition: a lion)'), levitas: t('Moisés, Aarón y sus hijos', 'Moses, Aaron and his sons'), levRef: '3.3.38',
    tribus: [{ name: t('Judá', 'Judah'), n: 74600 }, { name: t('Isacar', 'Issachar'), n: 54400 }, { name: t('Zabulón', 'Zebulun'), n: 57400 }] },
  { lado: 'S', bandera: t('Rubén (tradición: un hombre)', 'Reuben (tradition: a man)'), levitas: t('Los hijos de Coat', 'The sons of Kohath'), levRef: '3.3.29',
    tribus: [{ name: t('Rubén', 'Reuben'), n: 46500 }, { name: t('Simeón', 'Simeon'), n: 59300 }, { name: t('Gad', 'Gad'), n: 45650 }] },
  { lado: 'O', bandera: t('Efraín (tradición: un buey)', 'Ephraim (tradition: an ox)'), levitas: t('Los hijos de Gersón', 'The sons of Gershon'), levRef: '3.3.23',
    tribus: [{ name: t('Efraín', 'Ephraim'), n: 40500 }, { name: t('Manasés', 'Manasseh'), n: 32200 }, { name: t('Benjamín', 'Benjamin'), n: 35400 }] },
  { lado: 'N', bandera: t('Dan (tradición: un águila)', 'Dan (tradition: an eagle)'), levitas: t('Los hijos de Merari', 'The sons of Merari'), levRef: '3.3.35',
    tribus: [{ name: t('Dan', 'Dan'), n: 62700 }, { name: t('Aser', 'Asher'), n: 41500 }, { name: t('Neftalí', 'Naphtali'), n: 53400 }] },
];

// ------------------------------------------------------------------ los templos
export type Parte = { key: string; n: number; name: T; ref: string; que: T; medidas?: T };
export const SALOMON: Parte[] = [
  { key: 'casa', n: 1, name: t('La casa', 'The house'), ref: '10.6.2', medidas: t('60 codos de largo, 20 de ancho y 30 de alto (27 × 9 × 13,5 m).', '60 cubits long, 20 wide and 30 high (90 × 30 × 45 ft).'),
    que: t('De piedra labrada antes de traerla: "ni martillos ni hachas se oyeron en la casa" mientras la edificaban (1 Reyes 6:7). Por dentro, todo cubierto de cedro y de oro.', 'Of stone made ready before it was brought: "there was neither hammer nor axe heard in the house" while it was building (1 Kings 6:7). Inside, all covered with cedar and gold.') },
  { key: 'portico', n: 2, name: t('El pórtico', 'The porch'), ref: '10.6.3', medidas: t('20 codos de ancho y 10 de fondo. 2 Crónicas 3:4 da 120 codos de alto; muchos creen que es un error de copia y el dibujo usa la altura de la casa.', '20 cubits wide and 10 deep. 2 Chronicles 3:4 gives a height of 120 cubits; many believe it is a copyist\'s error, and the drawing uses the height of the house.'),
    que: t('La entrada, mirando al oriente.', 'The entrance, facing east.') },
  { key: 'columnas', n: 3, name: t('Jaquín y Boaz', 'Jachin and Boaz'), ref: '10.7.15-22', medidas: t('18 codos de alto más capiteles de 5 (unos 10 m), y 12 codos de circunferencia.', '18 cubits high plus chapiters of 5 (about 34 ft), and 12 cubits around.'),
    que: t('Dos columnas de bronce a la entrada. Jaquín quiere decir "Él establecerá"; Boaz, "en Él hay fuerza". Sus capiteles tenían redes y granadas.', 'Two pillars of brass at the entrance. Jachin means "he shall establish"; Boaz, "in it is strength". Their chapiters had nets and pomegranates.') },
  { key: 'camaras', n: 4, name: t('Las cámaras', 'The side chambers'), ref: '10.6.5-10', medidas: t('Tres pisos alrededor, de 5, 6 y 7 codos de ancho.', 'Three stories around, 5, 6 and 7 cubits wide.'),
    que: t('Cuartos para guardar los tesoros y las cosas del templo.', 'Rooms to store the treasures and things of the temple.') },
  { key: 'santisimo', n: 5, name: t('El Lugar Santísimo', 'The most holy place'), ref: '10.6.19-28', medidas: t('Un cubo de 20 codos (9 m) por lado, todo de oro.', 'A cube of 20 cubits (30 ft) on each side, all gold.'),
    que: t('Allí estaba el arca, bajo dos querubines de madera de olivo cubiertos de oro, de 10 codos de alto, con las alas tocando de pared a pared.', 'The ark stood there, under two cherubims of olive wood overlaid with gold, 10 cubits high, their wings touching wall to wall.') },
  { key: 'santo', n: 6, name: t('El Lugar Santo', 'The holy place'), ref: '13.4.7-8', medidas: t('40 codos de largo (18 m).', '40 cubits long (60 ft).'),
    que: t('Diez candeleros de oro, diez mesas y el altar de oro del incienso.', 'Ten candlesticks of gold, ten tables and the golden altar of incense.') },
  { key: 'mar', n: 7, name: t('El mar de bronce', 'The molten sea'), ref: '10.7.23-26', medidas: t('10 codos de borde a borde y 5 de alto (4,5 × 2,25 m). Cabían 2.000 batos (unos 44.000 litros).', '10 cubits brim to brim and 5 high (15 × 7.5 ft). It held 2,000 baths (about 11,500 gallons).'),
    que: t('Un enorme tanque de bronce sobre doce bueyes, tres mirando a cada lado. Allí se lavaban los sacerdotes.', 'A huge brass tank on twelve oxen, three looking toward each side. The priests washed there.') },
  { key: 'fuentes', n: 8, name: t('Las diez fuentes', 'The ten lavers'), ref: '10.7.27-39', medidas: t('Basas de 4 × 4 codos, con ruedas.', 'Bases of 4 × 4 cubits, on wheels.'),
    que: t('Cinco a cada lado de la casa, para lavar lo que se ofrecía en holocausto (2 Crónicas 4:6).', 'Five on each side of the house, to wash the things offered for burnt offering (2 Chronicles 4:6).') },
  { key: 'altar', n: 9, name: t('El altar de bronce', 'The altar of brass'), ref: '13.4.1', medidas: t('20 × 20 codos y 10 de alto (9 × 9 × 4,5 m).', '20 × 20 cubits and 10 high (30 × 30 × 15 ft).'),
    que: t('Cuatro veces más ancho que el del tabernáculo. Cuando Salomón oró, descendió fuego del cielo y consumió el holocausto (2 Crónicas 7:1).', 'Four times wider than the tabernacle\'s. When Solomon prayed, fire came down from heaven and consumed the burnt offering (2 Chronicles 7:1).') },
  { key: 'atrio', n: 10, name: t('El atrio de los sacerdotes', 'The court of the priests'), ref: '10.6.36', medidas: t('La Biblia no da sus medidas; el dibujo es aproximado.', 'The Bible does not give its size; the drawing is approximate.'),
    que: t('Un muro de tres hileras de piedra labrada y una de vigas de cedro. Afuera había un atrio grande para el pueblo.', 'A wall of three rows of hewed stone and a row of cedar beams. Outside was the great court for the people.') },
];

export const HERODES: Parte[] = [
  { key: 'santuario', n: 1, name: t('El santuario', 'The sanctuary'), ref: '39.24.1-2', medidas: t('Unos 100 codos de alto (45 m), de piedra blanca y oro.', 'About 100 cubits high (150 ft), of white stone and gold.'),
    que: t('Herodes lo comenzó en el 20 a. C.; "en cuarenta y seis años fue edificado este templo" (Juan 2:20). Los discípulos le mostraban a Jesús sus piedras, y Él les dijo que no quedaría piedra sobre piedra.', 'Herod began it in 20 BC; "forty and six years was this temple in building" (John 2:20). The disciples showed Jesus its stones, and he told them not one stone would be left upon another.') },
  { key: 'velo', n: 2, name: t('El velo', 'The veil'), ref: '39.27.51', medidas: t('Según escritores judíos de la época, unos 40 codos de alto (18 m).', 'According to Jewish writers of the time, about 40 cubits high (60 ft).'),
    que: t('Cuando Jesús murió, "el velo del templo se rasgó en dos, de arriba abajo".', 'When Jesus died, "the veil of the temple was rent in twain from the top to the bottom".') },
  { key: 'israel', n: 3, name: t('Atrio de Israel y de los sacerdotes', 'Court of Israel and of the priests'), ref: '41.1.8-10',
    que: t('Solo hombres judíos. Allí estaba el altar de los sacrificios. Zacarías estaba sirviendo aquí cuando el ángel le anunció a Juan el Bautista.', 'Jewish men only. The altar of sacrifice was there. Zacharias was serving here when the angel announced John the Baptist.') },
  { key: 'mujeres', n: 4, name: t('Atrio de las mujeres', 'Court of the women'), ref: '40.12.41-44',
    que: t('Hasta aquí podían llegar las mujeres judías. Aquí estaban las alcancías de las ofrendas, donde la viuda echó sus dos blancas.', 'Jewish women could come this far. The offering chests were here, where the widow cast in her two mites.') },
  { key: 'gentiles', n: 5, name: t('Atrio de los gentiles', 'Court of the Gentiles'), ref: '40.11.15-17',
    que: t('El patio grande, abierto a todos. Aquí estaban los cambistas y los que vendían palomas, y Jesús los echó: "Mi casa será llamada casa de oración para todas las naciones".', 'The great open yard, open to all. The money changers and dove sellers were here, and Jesus drove them out: "My house shall be called of all nations the house of prayer".') },
  { key: 'soreg', n: 6, name: t('La barrera (el soreg)', 'The barrier (the soreg)'), ref: '48.2.14',
    que: t('Un muro bajo con carteles en griego y latín: un gentil que pasara podía morir. Se encontraron dos de esos carteles. Pablo dice que Cristo derribó "la pared intermedia de separación".', 'A low wall with signs in Greek and Latin: a Gentile who passed could be put to death. Two of those signs have been found. Paul says Christ broke down "the middle wall of partition".') },
  { key: 'portico', n: 7, name: t('El pórtico de Salomón', 'Solomon\'s porch'), ref: '42.10.23',
    que: t('Una galería de columnas en el lado este. Jesús caminaba allí en invierno, y la primera iglesia se reunía allí (Hechos 5:12).', 'A colonnade on the east side. Jesus walked there in winter, and the first church met there (Acts 5:12).') },
  { key: 'real', n: 8, name: t('El pórtico real', 'The royal porch'), ref: '43.3.1-10',
    que: t('Una gran sala de columnas en el lado sur. Abajo, las escalinatas del sur y las puertas por donde entraba el pueblo; cerca de allí estaban los baños rituales.', 'A great hall of columns on the south side. Below were the southern steps and the gates where the people came in; the ritual baths were near there.') },
  { key: 'antonia', n: 9, name: t('La torre Antonia', 'The Antonia fortress'), ref: '43.21.30-37',
    que: t('El cuartel romano pegado al templo. Desde aquí bajaron los soldados a rescatar a Pablo, y desde sus escalones les habló a la multitud.', 'The Roman barracks joined to the temple. From here the soldiers ran down to rescue Paul, and from its stairs he spoke to the crowd.') },
  { key: 'pinaculo', n: 10, name: t('El pináculo', 'The pinnacle'), ref: '39.4.5',
    que: t('Probablemente la esquina sureste, sobre el valle del Cedrón, a más de 40 m de altura. Allí tentó el diablo a Jesús.', 'Probably the southeast corner, above the Kidron valley, more than 130 ft high. There the devil tempted Jesus.') },
];
