const two = (value: number) => String(value).padStart(2, '0');

/**
 * Name für ein Profil ohne eigenen Namen: Jahr-Monat-Tag, Uhrzeit mit Sekunden, dann die Kategorie.
 * Die Uhrzeit trennt Bindestriche statt Doppelpunkten, damit der Name auch als Dateiname taugt.
 */
export function autoProfileName(category: string, now = new Date()): string {
  const date = `${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const time = `${two(now.getHours())}-${two(now.getMinutes())}-${two(now.getSeconds())}`;
  return `${date} ${time} ${category}`;
}
