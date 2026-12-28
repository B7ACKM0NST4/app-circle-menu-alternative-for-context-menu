// Erweiterung für KWin: Ein Rechtsklick auf den Desktop öffnet das Circle Menu statt des Menüs von KDE.
//
// Sie läuft im Fenstermanager selbst, ein Fehler hier träfe die ganze Sitzung. Darum macht sie nur,
// was ein Programm unter Wayland nicht darf: den Klick abfangen, das Symbol darunter markieren und
// eine der festgelegten Tasten an den Desktop geben. Alles Weitere macht das Programm.
#include <input.h>
#include <input_event.h>
#include <keyboard_input.h>
#include <plugin.h>
#include <pointer_input.h>
#include <window.h>
#include <workspace.h>
#include <xkb.h>

#include <KConfig>
#include <KConfigGroup>

#include <QDBusConnection>
#include <QDBusConnectionInterface>
#include <QDBusMessage>
#include <QDBusServiceWatcher>
#include <QJsonDocument>
#include <QJsonObject>
#include <QTimer>

#include <linux/input-event-codes.h>
#include <xkbcommon/xkbcommon-keysyms.h>

#include <chrono>
#include <optional>

using namespace KWin;

static const QString SERVICE = QStringLiteral("org.circlemenu.Trigger");
static const QString PATH = QStringLiteral("/org/circlemenu/Trigger");
static const QString OWN_PATH = QStringLiteral("/org/circlemenu/Desktop");

struct Keys
{
    std::vector<uint32_t> modifiers;
    xkb_keysym_t key;
};

// Nur diese Tasten gibt es, damit kein anderes Programm hierüber Beliebiges tippen kann.
static std::optional<Keys> keysFor(const QString &action)
{
    static const QHash<QString, Keys> keys{
        {QStringLiteral("open"), {{}, XKB_KEY_Return}},
        {QStringLiteral("copy"), {{KEY_LEFTCTRL}, XKB_KEY_c}},
        {QStringLiteral("cut"), {{KEY_LEFTCTRL}, XKB_KEY_x}},
        {QStringLiteral("paste"), {{KEY_LEFTCTRL}, XKB_KEY_v}},
        {QStringLiteral("rename"), {{}, XKB_KEY_F2}},
        {QStringLiteral("delete"), {{}, XKB_KEY_Delete}},
        {QStringLiteral("properties"), {{KEY_LEFTALT}, XKB_KEY_Return}},
        {QStringLiteral("undo"), {{KEY_LEFTCTRL}, XKB_KEY_z}},
        {QStringLiteral("redo"), {{KEY_LEFTCTRL, KEY_LEFTSHIFT}, XKB_KEY_z}},
        {QStringLiteral("refresh"), {{}, XKB_KEY_F5}},
    };
    const auto found = keys.constFind(action);
    return found == keys.constEnd() ? std::nullopt : std::optional(*found);
}

static std::chrono::microseconds now()
{
    return std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now().time_since_epoch());
}

static const Window *desktopAt(const QPointF &position)
{
    const Window *window = input()->findToplevel(position);
    return window && window->isDesktop() ? window : nullptr;
}

static void click(uint32_t button)
{
    input()->pointer()->processButton(button, PointerButtonState::Pressed, now());
    input()->pointer()->processButton(button, PointerButtonState::Released, now());
}

// Gibt nur den fertigen Wert heraus: Eine Gruppe ohne ihre Datei ließe KWin abstürzen.
template<typename Value>
static Value desktopSetting(const char *name, Value fallback)
{
    const KConfig file(QStringLiteral("kdeglobals"));
    const KConfigGroup group(&file, QStringLiteral("KDE"));
    return group.readEntry(name, fallback);
}

// Öffnet KDE Symbole schon beim einfachen Klick, würde das Markieren sie starten.
static bool opensWithSingleClick()
{
    return desktopSetting("SingleClick", false);
}

class TriggerPlugin : public Plugin, public InputEventFilter
{
    Q_OBJECT
    Q_CLASSINFO("D-Bus Interface", "org.circlemenu.Desktop")

public:
    // Hinter Sperrbildschirm, offenen Menüs und Titelleisten, aber vor den Programmen.
    TriggerPlugin()
        : InputEventFilter(InputFilterOrder::XWayland)
        , m_watcher(SERVICE, QDBusConnection::sessionBus(), QDBusServiceWatcher::WatchForOwnerChange)
    {
        connect(&m_watcher, &QDBusServiceWatcher::serviceOwnerChanged, this,
                [this](const QString &, const QString &, const QString &owner) { m_programRuns = !owner.isEmpty(); });
        QDBusConnection bus = QDBusConnection::sessionBus();
        m_programRuns = bus.interface()->isServiceRegistered(SERVICE);
        bus.registerObject(OWN_PATH, this, QDBusConnection::ExportScriptableSlots);
        input()->installInputEventFilter(this);
    }

    ~TriggerPlugin() override
    {
        QDBusConnection::sessionBus().unregisterObject(OWN_PATH);
    }

    bool pointerButton(PointerButtonEvent *event) override
    {
        if (event->button == Qt::LeftButton && event->state == PointerButtonState::Pressed) {
            m_lastLeftPress = now();
        }
        if (event->button != Qt::RightButton || m_passThrough) {
            return false;
        }
        if (event->state == PointerButtonState::Pressed) {
            m_swallowed = belongsToMenu(event);
            return m_swallowed;
        }
        // Wer das Drücken nicht gesehen hat, darf auch das Loslassen nicht bekommen.
        if (!std::exchange(m_swallowed, false)) {
            return false;
        }
        // Erst nach diesem Ereignis klicken, KWin verarbeitet es gerade noch.
        QTimer::singleShot(untilSingleClick(), this, [this, position = event->position] { openCircle(position); });
        return true;
    }

public Q_SLOTS:
    /// Gibt die Taste für diese Aktion an den Desktop, aber nur, wenn er gerade aktiv ist.
    Q_SCRIPTABLE bool run(const QString &action)
    {
        const Window *active = workspace()->activeWindow();
        const auto keys = keysFor(action);
        return active && active->isDesktop() && keys && press(*keys);
    }

    /// Markiert, was an dieser Stelle auf dem Desktop liegt. Kurz nach einem Linksklick lehnt sie ab.
    Q_SCRIPTABLE bool select(int x, int y)
    {
        return !opensWithSingleClick() && untilSingleClick().count() == 0 && atPosition(QPointF(x, y), BTN_LEFT, true);
    }

    /// Soll ein Rechtsklick den Kreis öffnen? Alles andere hier geht auch ohne, für die Tastenkombination.
    Q_SCRIPTABLE void setRightClick(bool on)
    {
        m_rightClick = on;
    }

    /// Öffnet dort das normale Menü von KDE. Die Maus bleibt an der Stelle, denn das Menü gehört dorthin.
    Q_SCRIPTABLE bool openMenu(int x, int y)
    {
        m_passThrough = true;
        const bool opened = atPosition(QPointF(x, y), BTN_RIGHT, false);
        m_passThrough = false;
        return opened;
    }

private:
    bool belongsToMenu(const PointerButtonEvent *event) const
    {
        // Ohne das Programm und mit Zusatztaste bleibt alles, wie KDE es vorsieht.
        return m_programRuns && m_rightClick && event->modifiers == Qt::NoModifier && event->buttons == Qt::RightButton
            && desktopAt(event->position) && !opensWithSingleClick();
    }

    // Zwei schnelle Linksklicks wären ein Doppelklick, der die Datei öffnet. So lange noch warten.
    std::chrono::milliseconds untilSingleClick() const
    {
        const std::chrono::milliseconds interval(desktopSetting("DoubleClickInterval", 400));
        const auto passed = std::chrono::duration_cast<std::chrono::milliseconds>(now() - m_lastLeftPress);
        return std::max(interval + std::chrono::milliseconds(20) - passed, std::chrono::milliseconds(0));
    }

    void openCircle(const QPointF &position)
    {
        if (!desktopAt(position)) {
            return;
        }
        // Erst durch einen Klick wird das Symbol markiert, und erst dann nimmt der Desktop Tasten an.
        click(BTN_LEFT);
        report(position);
    }

    bool atPosition(const QPointF &position, uint32_t button, bool returnAfterwards)
    {
        if (!desktopAt(position)) {
            return false;
        }
        PointerInputRedirection *pointer = input()->pointer();
        const QPointF before = pointer->pos();
        pointer->warp(position);
        click(button);
        if (returnAfterwards) {
            pointer->warp(before);
        }
        return true;
    }

    bool press(const Keys &keys)
    {
        KeyboardInputRedirection *keyboard = input()->keyboard();
        // Auf deutschen Tastaturen liegt Z woanders, darum die Taste im eingestellten Layout suchen.
        const auto code = keyboard->xkb()->keycodeFromKeysym(keys.key);
        if (!code) {
            return false;
        }
        for (const uint32_t modifier : keys.modifiers) {
            keyboard->processKey(modifier, KeyboardKeyState::Pressed, now());
        }
        keyboard->processKey(code->keyCode, KeyboardKeyState::Pressed, now());
        keyboard->processKey(code->keyCode, KeyboardKeyState::Released, now());
        for (const uint32_t modifier : keys.modifiers) {
            keyboard->processKey(modifier, KeyboardKeyState::Released, now());
        }
        return true;
    }

    void report(const QPointF &position) const
    {
        const Window *window = desktopAt(position);
        if (!window) {
            return;
        }
        const QJsonObject target{
            {QStringLiteral("id"), window->internalId().toString()},
            {QStringLiteral("class"), window->resourceClass().toLower()},
            {QStringLiteral("processId"), qMax<int>(window->pid(), 0)},
            {QStringLiteral("title"), window->caption()},
            {QStringLiteral("isDesktop"), true},
            {QStringLiteral("left"), qRound(window->clientGeometry().x())},
            {QStringLiteral("top"), qRound(window->clientGeometry().y())},
        };
        const QJsonObject message{
            {QStringLiteral("shortcut"), 0},
            {QStringLiteral("x"), qRound(position.x())},
            {QStringLiteral("y"), qRound(position.y())},
            {QStringLiteral("window"), target},
            {QStringLiteral("selected"), true},
        };
        QDBusMessage call = QDBusMessage::createMethodCall(SERVICE, PATH, SERVICE, QStringLiteral("Pressed"));
        call << QString::fromUtf8(QJsonDocument(message).toJson(QJsonDocument::Compact));
        // Nicht auf Antwort warten, sonst stünde der ganze Bildschirm still.
        QDBusConnection::sessionBus().asyncCall(call);
    }

    QDBusServiceWatcher m_watcher;
    std::chrono::microseconds m_lastLeftPress{0};
    bool m_programRuns = false;
    // Aus, bis das Programm seine Einstellungen gelesen hat.
    bool m_rightClick = false;
    bool m_swallowed = false;
    bool m_passThrough = false;
};

class TriggerFactory : public PluginFactory
{
    Q_OBJECT
    Q_PLUGIN_METADATA(IID PluginFactory_iid FILE "metadata.json")
    Q_INTERFACES(KWin::PluginFactory)

public:
    std::unique_ptr<Plugin> create() const override
    {
        return std::make_unique<TriggerPlugin>();
    }
};

#include "trigger.moc"
