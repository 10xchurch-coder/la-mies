// El nombre corto de una provincia, estado o departamento (sin nada de la base, para poder probarlo solo).
/** "Provincia de Misiones" → "Misiones"; "Departamento de Itapúa" → "Itapúa". */
export function regionShort(name: string): string {
  // El artículo que es parte del nombre se queda ("La Pampa", "La Rioja"); solo se saca el "de la" en minúscula.
  return name.replace(/^(?:Provincia|Departamento|Región|Estado|Comunidad|Distrito|Municipio|Gobernación) (?:de la |de los |de las |del |de )?/, '')
    .replace(/^Metropolitana de /, '') || name;
}

