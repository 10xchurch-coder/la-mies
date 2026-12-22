// i18n-skip-file: cada texto ya trae su español y su inglés.
// Recorridos guiados por los Evangelios: el mapa va de lugar en lugar, con la historia, la cita y qué hay hoy en ese lugar.
// "trad": el lugar es de tradición (no está comprobado). Coordenadas aproximadas de los sitios de hoy.
// Citas: "libro.capítulo.versículo" (39 = Mateo, 40 = Marcos, 41 = Lucas, 42 = Juan, 43 = Hechos).
import type { T } from '@/lib/ayudasDatos';

const t = (es: string, en: string): T => ({ es, en });

export type Parada = { name: T; la: number; lo: number; z: number; ref: string; que: T; hoy: T; trad?: boolean };
export type Recorrido = { key: string; name: T; about: T; jerusalen?: boolean; paradas: Parada[] };

export const RECORRIDOS: Recorrido[] = [
  { key: 'semana', jerusalen: true, name: t('La última semana de Jesús', 'The last week of Jesus'),
    about: t('Desde Betania hasta la tumba vacía: los lugares de la semana de la cruz, en la Jerusalén de su tiempo.', 'From Bethany to the empty tomb: the places of the week of the cross, in the Jerusalem of his day.'),
    paradas: [
      { name: t('Betania', 'Bethany'), la: 31.7714, lo: 35.2614, z: 0.03, ref: '42.12.1-3',
        que: t('Seis días antes de la Pascua, Jesús cenó en casa de Lázaro, a quien había resucitado. María le ungió los pies con un perfume de mucho precio.', 'Six days before the passover, Jesus supped in the house of Lazarus, whom he had raised. Mary anointed his feet with very costly ointment.'),
        hoy: t('El pueblo de al-Eizariya ("el lugar de Lázaro"), con una tumba que la tradición señala como la de Lázaro.', 'The town of al-Eizariya ("the place of Lazarus"), with a tomb that tradition points to as Lazarus\'.') },
      { name: t('La entrada triunfal', 'The triumphal entry'), la: 31.7795, lo: 35.2490, z: 0.025, ref: '39.21.1-11', trad: true,
        que: t('Desde Betfagé, en el monte de los Olivos, Jesús bajó montado en un asno. La gente tendía sus mantos y ramas y gritaba: "¡Hosanna al Hijo de David!" Así se cumplió Zacarías 9:9.', 'From Bethphage, on the mount of Olives, Jesus rode down on an ass. The people spread their garments and branches and cried: "Hosanna to the Son of David!" So Zechariah 9:9 was fulfilled.'),
        hoy: t('Cada Domingo de Ramos mucha gente baja por el mismo camino, desde Betfagé hasta la ciudad vieja.', 'Every Palm Sunday many people walk down the same road, from Bethphage to the old city.') },
      { name: t('El templo', 'The temple'), la: 31.7780, lo: 35.2354, z: 0.012, ref: '39.21.12-13',
        que: t('Jesús echó a los cambistas y a los que vendían palomas: "Mi casa, casa de oración será llamada; mas vosotros la habéis hecho cueva de ladrones." Esa semana enseñó cada día en el templo.', 'Jesus cast out the money changers and those who sold doves: "My house shall be called the house of prayer; but ye have made it a den of thieves." That week he taught daily in the temple.'),
        hoy: t('La explanada del templo, con la Cúpula de la Roca. Del templo no quedó piedra sobre piedra; solo quedan los muros de contención, como el Muro Occidental.', 'The Temple Mount, with the Dome of the Rock. Not one stone of the temple was left on another; only the retaining walls remain, like the Western Wall.') },
      { name: t('El monte de los Olivos', 'The mount of Olives'), la: 31.7787, lo: 35.2440, z: 0.02, ref: '39.24.3',
        que: t('Sentado frente al templo, Jesús les anunció a sus discípulos la destrucción del templo, las señales del fin y su venida en gloria (Mateo 24–25).', 'Sitting over against the temple, Jesus told his disciples of the temple\'s destruction, the signs of the end and his coming in glory (Matthew 24–25).'),
        hoy: t('Un monte lleno de tumbas judías, iglesias y un mirador con la mejor vista de la ciudad vieja.', 'A hill full of Jewish graves, churches and a lookout with the best view of the old city.') },
      { name: t('El aposento alto', 'The upper room'), la: 31.7717, lo: 35.2290, z: 0.012, ref: '41.22.7-20', trad: true,
        que: t('Jesús celebró la Pascua con sus discípulos, les lavó los pies y les dio el pan y la copa: "Esto es mi cuerpo, que por vosotros es dado."', 'Jesus kept the passover with his disciples, washed their feet and gave them the bread and the cup: "This is my body which is given for you."'),
        hoy: t('El "Cenáculo" en el monte Sion: un salón de la época de las cruzadas, en el lugar que señala la tradición.', 'The "Cenacle" on mount Zion: a hall from the crusader period, where tradition places it.') },
      { name: t('Getsemaní', 'Gethsemane'), la: 31.7794, lo: 35.2397, z: 0.01, ref: '39.26.36-46',
        que: t('Jesús oró en agonía: "No sea como yo quiero, sino como tú." Judas llegó con soldados y lo entregó con un beso.', 'Jesus prayed in agony: "Not as I will, but as thou wilt." Judas came with soldiers and betrayed him with a kiss.'),
        hoy: t('Un huerto con olivos muy antiguos al pie del monte de los Olivos, junto a la Iglesia de Todas las Naciones. Getsemaní quiere decir "prensa de aceite".', 'A garden of very old olive trees at the foot of the mount of Olives, beside the Church of All Nations. Gethsemane means "oil press".') },
      { name: t('La casa de Caifás', 'The house of Caiaphas'), la: 31.7716, lo: 35.2318, z: 0.01, ref: '39.26.57-75', trad: true,
        que: t('Jesús fue juzgado de noche ante el sumo sacerdote. Afuera, en el patio, Pedro lo negó tres veces y cantó el gallo.', 'Jesus was tried by night before the high priest. Outside in the courtyard Peter denied him three times and the cock crew.'),
        hoy: t('La iglesia de San Pedro en Gallicantu ("el canto del gallo"), con una escalinata de piedra de la época de Jesús.', 'The church of St. Peter in Gallicantu ("cock\'s crow"), with a stone stairway from the time of Jesus.') },
      { name: t('Ante Pilato', 'Before Pilate'), la: 31.7764, lo: 35.2285, z: 0.012, ref: '42.19.1-16',
        que: t('Pilato lo interrogó en el pretorio, lo mandó azotar y, aunque no halló delito en él, lo entregó para ser crucificado.', 'Pilate questioned him in the judgment hall, had him scourged and, though he found no fault in him, delivered him to be crucified.'),
        hoy: t('No se sabe con certeza dónde estaba el pretorio: muchos creen que en el palacio de Herodes (junto a la Torre de David, aquí), otros en la torre Antonia.', 'No one knows for sure where the judgment hall was: many think in Herod\'s palace (by the Tower of David, here), others in the Antonia fortress.') },
      { name: t('El Gólgota', 'Golgotha'), la: 31.7784, lo: 35.2296, z: 0.01, ref: '42.19.17-30', trad: true,
        que: t('"Lugar de la Calavera". Fuera de la puerta de la ciudad crucificaron a Jesús entre dos malhechores. Dijo: "Consumado es", y entregó el espíritu.', '"The place of a skull". Outside the city gate they crucified Jesus between two malefactors. He said, "It is finished", and gave up the ghost.'),
        hoy: t('Dos lugares: la Iglesia del Santo Sepulcro (la tradición más antigua, de alrededor del año 325) y, al norte, la "Tumba del Jardín", que prefieren muchos evangélicos. Lo cierto es que estaba fuera del muro de entonces.', 'Two places: the Church of the Holy Sepulchre (the oldest tradition, from about AD 325) and, to the north, the "Garden Tomb", preferred by many evangelicals. What is certain is that it was outside the wall of that day.') },
      { name: t('La tumba vacía', 'The empty tomb'), la: 31.7838, lo: 35.2299, z: 0.01, ref: '42.20.1-18', trad: true,
        que: t('El primer día de la semana, María Magdalena halló la piedra quitada. "No está aquí, pues ha resucitado, como dijo" (Mateo 28:6).', 'On the first day of the week, Mary Magdalene found the stone taken away. "He is not here: for he is risen, as he said" (Matthew 28:6).'),
        hoy: t('La "Tumba del Jardín", una tumba cavada en la roca, en un huerto, cerca de una colina que parece una calavera. Sea cual sea el lugar, la tumba está vacía.', 'The "Garden Tomb", a tomb hewn in the rock, in a garden, near a hill that looks like a skull. Whichever the place, the tomb is empty.') },
      { name: t('La ascensión', 'The ascension'), la: 31.7787, lo: 35.2447, z: 0.03, ref: '43.1.9-12',
        que: t('Cuarenta días después, desde el monte de los Olivos, cerca de Betania, Jesús fue alzado al cielo. "Este mismo Jesús… así vendrá como le habéis visto ir al cielo."', 'Forty days later, from the mount of Olives, near Bethany, Jesus was taken up into heaven. "This same Jesus… shall so come in like manner as ye have seen him go into heaven."'),
        hoy: t('En la cima del monte hay una capilla pequeña de la Ascensión. Zacarías 14:4 dice que sus pies se posarán otra vez sobre este monte.', 'At the top of the hill there is a small chapel of the Ascension. Zechariah 14:4 says his feet shall stand again on this mount.') },
    ] },
  { key: 'galilea', name: t('Jesús en Galilea', 'Jesus in Galilee'),
    about: t('Donde Jesús vivió y pasó la mayor parte de su ministerio: alrededor del mar de Galilea.', 'Where Jesus lived and spent most of his ministry: around the sea of Galilee.'),
    paradas: [
      { name: t('Nazaret', 'Nazareth'), la: 32.7021, lo: 35.2978, z: 0.06, ref: '41.4.16-30',
        que: t('Donde se crió. En la sinagoga leyó Isaías 61: "El Espíritu del Señor está sobre mí", y los de su pueblo lo quisieron despeñar.', 'Where he was brought up. In the synagogue he read Isaiah 61: "The Spirit of the Lord is upon me", and his own townspeople tried to throw him off a cliff.'),
        hoy: t('Una ciudad grande, la más poblada de árabes en Israel, con la Basílica de la Anunciación.', 'A large city, the largest Arab city in Israel, with the Basilica of the Annunciation.') },
      { name: t('Caná', 'Cana'), la: 32.7466, lo: 35.3388, z: 0.06, ref: '42.2.1-11', trad: true,
        que: t('En una boda convirtió el agua en vino: su primera señal. "Haced todo lo que os dijere."', 'At a wedding he turned water into wine: his first sign. "Whatsoever he saith unto you, do it."'),
        hoy: t('Kafr Kanna, con iglesias que recuerdan la boda. Otros creen que la Caná de la Biblia es Khirbet Qana, unos 8 km al norte.', 'Kafr Kanna, with churches that recall the wedding. Others think the Bible\'s Cana is Khirbet Qana, about 5 miles north.') },
      { name: t('Capernaum', 'Capernaum'), la: 32.8806, lo: 35.5751, z: 0.03, ref: '40.2.1-12',
        que: t('"Su ciudad". Sanó a la suegra de Pedro y a un paralítico que bajaron por el techo. Muchas de sus obras fueron aquí, y aun así no se arrepintieron (Mateo 11:23).', '"His own city". He healed Peter\'s wife\'s mother and a paralytic let down through the roof. Many of his works were done here, yet they did not repent (Matthew 11:23).'),
        hoy: t('Ruinas: una sinagoga de piedra blanca (de después de Jesús, sobre una más antigua) y una casa que muchos creen que fue la de Pedro.', 'Ruins: a white stone synagogue (from after Jesus, built over an older one) and a house many believe was Peter\'s.') },
      { name: t('El monte de las bienaventuranzas', 'The mount of Beatitudes'), la: 32.8812, lo: 35.5560, z: 0.03, ref: '39.5.1-12', trad: true,
        que: t('"Viendo la multitud, subió al monte" y enseñó el Sermón del Monte: "Bienaventurados los pobres en espíritu…"', '"Seeing the multitudes, he went up into a mountain" and taught the Sermon on the Mount: "Blessed are the poor in spirit…"'),
        hoy: t('Una ladera sobre el lago con una iglesia de ocho lados, una por cada bienaventuranza.', 'A hillside above the lake with an eight-sided church, one side for each beatitude.') },
      { name: t('Tabgha', 'Tabgha'), la: 32.8737, lo: 35.5487, z: 0.03, ref: '42.21.1-17', trad: true,
        que: t('A la orilla, Jesús resucitado preparó pescado y pan para sus discípulos y le preguntó a Pedro tres veces: "¿Me amas?" La tradición también pone aquí la multiplicación de los panes.', 'On the shore, the risen Jesus made fish and bread for his disciples and asked Peter three times, "Lovest thou me?" Tradition also places the feeding of the five thousand here.'),
        hoy: t('Dos iglesias junto al agua: la de la Multiplicación (con un mosaico antiguo de panes y peces) y la del Primado de Pedro.', 'Two churches by the water: the Multiplication (with an ancient mosaic of loaves and fishes) and the Primacy of Peter.') },
      { name: t('El mar de Galilea', 'The sea of Galilee'), la: 32.8300, lo: 35.5900, z: 0.15, ref: '39.14.22-33',
        que: t('Jesús calmó la tormenta y caminó sobre el agua. Pedro caminó también, hasta que tuvo miedo. "¡Hombre de poca fe!, ¿por qué dudaste?"', 'Jesus calmed the storm and walked on the water. Peter walked too, until he was afraid. "O thou of little faith, wherefore didst thou doubt?"'),
        hoy: t('El lago Kinneret: 21 km de largo, a 210 m bajo el nivel del mar. En 1986 se encontró en el barro un bote de pescadores del tiempo de Jesús.', 'Lake Kinneret: 13 miles long, 690 feet below sea level. In 1986 a fishing boat from the time of Jesus was found in the mud.') },
      { name: t('Gadara (Kursi)', 'Gadara (Kursi)'), la: 32.8257, lo: 35.6508, z: 0.03, ref: '40.5.1-20', trad: true,
        que: t('Del otro lado del lago, Jesús libró a un hombre poseído por una legión de demonios, que entraron en un hato de cerdos.', 'Across the lake, Jesus freed a man possessed by a legion of devils, which entered a herd of swine.'),
        hoy: t('Kursi: ruinas de un monasterio antiguo junto a una ladera empinada que baja al lago.', 'Kursi: ruins of an ancient monastery beside a steep slope down to the lake.') },
      { name: t('Cesarea de Filipo', 'Caesarea Philippi'), la: 33.2486, lo: 35.6944, z: 0.06, ref: '39.16.13-20',
        que: t('Jesús preguntó: "¿Quién decís que soy yo?" Pedro respondió: "Tú eres el Cristo, el Hijo del Dios viviente."', 'Jesus asked, "Whom say ye that I am?" Peter answered, "Thou art the Christ, the Son of the living God."'),
        hoy: t('Banias: una de las fuentes del río Jordán, al pie del monte Hermón, junto a una cueva con nichos de templos paganos.', 'Banias: one of the sources of the Jordan river, at the foot of mount Hermon, beside a cave with niches of pagan shrines.') },
      { name: t('El monte de la transfiguración', 'The mount of transfiguration'), la: 32.6870, lo: 35.3903, z: 0.06, ref: '39.17.1-9', trad: true,
        que: t('Su rostro resplandeció como el sol y aparecieron Moisés y Elías. "Este es mi Hijo amado; a él oíd."', 'His face did shine as the sun and Moses and Elias appeared. "This is my beloved Son; hear ye him."'),
        hoy: t('La tradición señala el monte Tabor, una montaña redonda en el valle de Jezreel. Otros creen que fue el monte Hermón, más cerca de Cesarea de Filipo.', 'Tradition points to mount Tabor, a round mountain in the Jezreel valley. Others believe it was mount Hermon, closer to Caesarea Philippi.') },
    ] },
  { key: 'navidad', name: t('El nacimiento de Jesús', 'The birth of Jesus'),
    about: t('De Nazaret a Belén, al templo, a Egipto y de vuelta a Nazaret.', 'From Nazareth to Bethlehem, to the temple, to Egypt and back to Nazareth.'),
    paradas: [
      { name: t('Nazaret', 'Nazareth'), la: 32.7021, lo: 35.2978, z: 0.08, ref: '41.1.26-38',
        que: t('El ángel Gabriel le anunció a María que sería la madre del Hijo del Altísimo. "He aquí la sierva del Señor."', 'The angel Gabriel told Mary she would be the mother of the Son of the Highest. "Behold the handmaid of the Lord."'),
        hoy: t('La Basílica de la Anunciación, en el centro de la ciudad.', 'The Basilica of the Annunciation, in the center of the city.') },
      { name: t('Belén', 'Bethlehem'), la: 31.7043, lo: 35.2076, z: 0.04, ref: '41.2.1-20',
        que: t('Por un censo de Augusto, José y María viajaron unos 150 km. Allí nació Jesús y lo acostaron en un pesebre. Los pastores vinieron a verlo. Así se cumplió Miqueas 5:2.', 'Because of a census of Augustus, Joseph and Mary travelled about 90 miles. There Jesus was born and laid in a manger. The shepherds came to see him. So Micah 5:2 was fulfilled.'),
        hoy: t('La Iglesia de la Natividad, una de las iglesias más antiguas del mundo (siglo IV), sobre una cueva que la tradición señala como el lugar del nacimiento.', 'The Church of the Nativity, one of the oldest churches in the world (4th century), over a cave that tradition points to as the birthplace.') },
      { name: t('El templo', 'The temple'), la: 31.7780, lo: 35.2354, z: 0.03, ref: '41.2.22-38',
        que: t('A los 40 días lo presentaron en el templo. Simeón lo tomó en brazos: "Han visto mis ojos tu salvación." También Ana, la profetisa, habló de Él.', 'At 40 days they presented him in the temple. Simeon took him in his arms: "Mine eyes have seen thy salvation." Anna the prophetess also spoke of him.'),
        hoy: t('La explanada del templo en Jerusalén, a 9 km de Belén.', 'The Temple Mount in Jerusalem, 6 miles from Bethlehem.') },
      { name: t('Egipto', 'Egypt'), la: 30.0060, lo: 31.2300, z: 3.5, ref: '39.2.13-15', trad: true,
        que: t('Después de la visita de los magos, un ángel le dijo a José que huyera a Egipto, porque Herodes buscaba matar al niño. "De Egipto llamé a mi Hijo" (Oseas 11:1).', 'After the visit of the wise men, an angel told Joseph to flee to Egypt, because Herod sought to kill the child. "Out of Egypt have I called my son" (Hosea 11:1).'),
        hoy: t('La Biblia no dice a qué parte de Egipto fueron. La tradición copta señala varios lugares, como una iglesia en el Viejo Cairo.', 'The Bible does not say what part of Egypt they went to. Coptic tradition points to several places, like a church in Old Cairo.') },
      { name: t('De vuelta a Nazaret', 'Back to Nazareth'), la: 32.7021, lo: 35.2978, z: 0.5, ref: '39.2.19-23',
        que: t('Muerto Herodes, volvieron y vivieron en Nazaret, "para que se cumpliese… que habría de ser llamado nazareno".', 'When Herod was dead they returned and dwelt in Nazareth, "that it might be fulfilled… He shall be called a Nazarene".'),
        hoy: t('Allí creció "en sabiduría y en estatura, y en gracia para con Dios y los hombres" (Lucas 2:52).', 'There he grew "in wisdom and stature, and in favour with God and man" (Luke 2:52).') },
    ] },
];

// La Jerusalén del tiempo de Jesús (muy aproximada): el muro de la ciudad y la explanada del templo.
export const MURO_JESUS: [number, number][] = [
  [31.7770, 35.2276], [31.7779, 35.2288], [31.7786, 35.2303], [31.7793, 35.2318], [31.7801, 35.2327], [31.7808, 35.2337],
  [31.7810, 35.2363], [31.7759, 35.2368], [31.7740, 35.2362], [31.7718, 35.2362], [31.7703, 35.2357], [31.7700, 35.2335],
  [31.7703, 35.2305], [31.7712, 35.2284], [31.7730, 35.2272], [31.7752, 35.2271],
];
export const EXPLANADA: [number, number][] = [[31.7808, 35.2337], [31.7810, 35.2363], [31.7759, 35.2368], [31.7760, 35.2344]];
export type Hito = { name: T; la: number; lo: number };
export const HITOS_ANTES: Hito[] = [
  { name: t('Templo', 'Temple'), la: 31.7781, lo: 35.2352 },
  { name: t('Torre Antonia', 'Antonia fortress'), la: 31.7803, lo: 35.2333 },
  { name: t('Palacio de Herodes', 'Herod\'s palace'), la: 31.7760, lo: 35.2280 },
  { name: t('Estanque de Betesda', 'Pool of Bethesda'), la: 31.7813, lo: 35.2357 },
  { name: t('Estanque de Siloé', 'Pool of Siloam'), la: 31.7704, lo: 35.2350 },
  { name: t('Valle del Cedrón', 'Kidron valley'), la: 31.7760, lo: 35.2382 },
];
export const HITOS_HOY: Hito[] = [
  { name: t('Cúpula de la Roca', 'Dome of the Rock'), la: 31.7781, lo: 35.2354 },
  { name: t('Muro Occidental', 'Western Wall'), la: 31.7767, lo: 35.2345 },
  { name: t('Torre de David', 'Tower of David'), la: 31.7762, lo: 35.2283 },
  { name: t('Santo Sepulcro', 'Holy Sepulchre'), la: 31.7784, lo: 35.2296 },
  { name: t('Tumba del Jardín', 'Garden Tomb'), la: 31.7838, lo: 35.2299 },
  { name: t('Puerta de Damasco', 'Damascus Gate'), la: 31.7816, lo: 35.2302 },
];
