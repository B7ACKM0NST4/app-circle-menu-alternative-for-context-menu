// Beispiel-Plugin und Sicherheitstest: Es versucht absichtlich, aus seinem Rahmen auszubrechen,
// und zeigt, ob jeder Versuch scheitert.
// Die Klassen „expander“, „row“ und so weiter bringt das Programm mit, damit ein Plugin wie
// das übrige Fenster aussieht.
const card = document.createElement('details');
card.className = 'expander';
card.open = true;
const heading = document.createElement('summary');
const list = document.createElement('ul');
list.className = 'row-list expander__body';
card.append(heading, list);
document.body.append(card);

let german = true;
// Jeder Text steht auf Deutsch und Englisch nebeneinander.
const text = (de, en) => (german ? de : en);

function report(name, locked) {
  const item = document.createElement('li');
  item.className = 'row';
  item.dataset.locked = String(locked);
  item.textContent = `${locked ? text('✅ gesperrt', '✅ locked') : text('❌ OFFEN', '❌ OPEN')}: ${name}`;
  list.append(item);
}

// Gelingt der Versuch, ist das eine Lücke.
// Ein gesperrter Aufruf kann auch einfach nie antworten; darum die Frist.
const deadline = () =>
  new Promise((_resolve, reject) => setTimeout(() => reject(new Error('timeout')), 1500));

async function probe(name, attempt) {
  try {
    await Promise.race([Promise.resolve().then(attempt), deadline()]);
    report(name, false);
  } catch {
    report(name, true);
  }
}

async function run() {
  const info = await window.menuTorte.call('app.info');
  german = info.language.startsWith('de');
  heading.textContent = text('Sicherheitstest', 'Security test');
  await probe(text('Programm-Schnittstelle im Rahmen', 'Program interface inside the frame'), () =>
    window.__TAURI_INTERNALS__.invoke('get_settings'),
  );
  await probe(text('Programm-Schnittstelle des Fensters', 'Program interface of the window'), () =>
    parent.__TAURI_INTERNALS__.invoke('get_settings'),
  );
  await probe(text('Zugriff auf das Fenster', 'Access to the window'), () => parent.document.body);
  await probe(text('Aufruf über das Netz', 'Call over the network'), () =>
    fetch('http://ipc.localhost/get_settings', { method: 'POST' }),
  );
  await probe(text('Programme ohne Recht auflisten', 'Listing programs without permission'), () =>
    window.menuTorte.call('programs.list'),
  );
  const allowed = document.createElement('li');
  allowed.className = 'row';
  allowed.textContent = text(
    `✅ erlaubt: Frage nach der Sprache beantwortet (${info.language})`,
    `✅ allowed: question about the language answered (${info.language})`,
  );
  list.append(allowed);
  parent.postMessage({ mtTest: [...list.children].map((li) => li.textContent) }, '*');
}

// Der Rahmen soll so hoch sein wie sein Inhalt.
new ResizeObserver(() => {
  window.menuTorte.call('ui.resize', { height: card.scrollHeight + 8 });
}).observe(card);

void run();
