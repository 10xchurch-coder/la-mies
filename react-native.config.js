// El lector de chips (NFC) va solo en Android por ahora. En el iPhone se saca hasta mandarle a Apple el video
// que pide (revisión 2.1 del 28/11/2026). Para volver a ponerlo en el iPhone: borrar "ios: null" y la línea de app.config.js.
module.exports = {
  dependencies: {
    'react-native-nfc-manager': { platforms: { ios: null } },
  },
};
