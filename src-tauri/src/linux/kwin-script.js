// Läuft in KWin, nicht im Programm. `kwin.rs` setzt die beiden Listen ein.
const SERVICE = 'org.circlemenu.Trigger';
const PATH = '/org/circlemenu/Trigger';
const shortcuts = [/*SHORTCUTS*/];
const programs = [/*PROGRAMS*/];

function isShown(window) {
  const onDesktop = window.desktops.length === 0 || window.desktops.includes(workspace.currentDesktop);
  return !window.minimized && !window.hidden && !window.deleted && onDesktop;
}

function windowAt(point) {
  const windows = workspace.stackingOrder;
  for (let i = windows.length - 1; i >= 0; i--) {
    const area = windows[i].frameGeometry;
    const inside =
      point.x >= area.x &&
      point.x < area.x + area.width &&
      point.y >= area.y &&
      point.y < area.y + area.height;
    if (inside && isShown(windows[i])) return windows[i];
  }
  return null;
}

function idOf(window) {
  return window ? String(window.internalId) : '';
}

function press(index) {
  const point = workspace.cursorPos;
  const window = windowAt(point);
  if (!window) return;
  const className = String(window.resourceClass).toLowerCase();
  // Aktionen wirken später auf das aktive Fenster, also muss es das unter der Maus sein.
  const names = [className, className.split('.').pop()];
  if (names.some((name) => programs.includes(name))) workspace.activeWindow = window;
  const report = {
    shortcut: index,
    x: Math.round(point.x),
    y: Math.round(point.y),
    window: {
      id: idOf(window),
      class: className,
      processId: Math.max(window.pid, 0),
      title: String(window.caption),
      isDesktop: window.desktopWindow,
      left: Math.round(window.clientGeometry.x),
      top: Math.round(window.clientGeometry.y),
    },
  };
  callDBus(SERVICE, PATH, SERVICE, 'Pressed', JSON.stringify(report));
}

shortcuts.forEach(([id, title, keys], index) => {
  registerShortcut(id, title, keys, () => press(index));
});

function reportActive(window) {
  callDBus(SERVICE, PATH, SERVICE, 'Activated', idOf(window));
}
workspace.windowActivated.connect(reportActive);
reportActive(workspace.activeWindow);
