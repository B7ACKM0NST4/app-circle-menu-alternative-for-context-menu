import { useTranslation } from 'react-i18next';

export type TriggerKind =
  | 'none'
  | 'middleButton'
  | 'rightHold'
  | 'rightClick'
  | 'xButton1'
  | 'xButton2'
  | 'hotkey'
  | 'hotkeyMouse';

const ACCENT = 'var(--color-accent)';
const BODY = 'var(--color-text)';

/** Maus von oben: Körper, linke und rechte Taste, Rad, zwei Seitentasten; die gewählte leuchtet. */
function Mouse({ lit }: { readonly lit: TriggerKind }) {
  const fill = (kind: TriggerKind) => (lit === kind ? ACCENT : BODY);
  const alpha = (kind: TriggerKind) => (lit === kind ? 1 : 0.28);
  const rightLit = lit === 'rightHold' || lit === 'rightClick';
  return (
    <g stroke="var(--color-background)" strokeWidth="1.5">
      <rect x="14" y="4" width="20" height="40" rx="10" fill={BODY} opacity="0.28" />
      <path d="M14 18V14a10 10 0 0 1 10-10v14z" fill={BODY} opacity="0.28" />
      <path
        d="M34 18V14a10 10 0 0 0-10-10v14z"
        fill={rightLit ? ACCENT : BODY}
        opacity={rightLit ? 1 : 0.28}
      />
      <rect
        x="22"
        y="7"
        width="4"
        height="9"
        rx="2"
        fill={fill('middleButton')}
        opacity={alpha('middleButton')}
      />
      <rect
        x="10.5"
        y="21"
        width="4.5"
        height="7"
        rx="2"
        fill={fill('xButton1')}
        opacity={alpha('xButton1')}
      />
      <rect
        x="10.5"
        y="30"
        width="4.5"
        height="7"
        rx="2"
        fill={fill('xButton2')}
        opacity={alpha('xButton2')}
      />
    </g>
  );
}

/** Zwei Tasten für die Tastenkombination, etwa „Strg“ und eine Buchstabentaste. */
function Keys() {
  return (
    <g>
      <rect x="4" y="14" width="30" height="20" rx="4" fill={ACCENT} />
      <text
        x="19"
        y="28"
        fontSize="9"
        fontWeight="700"
        textAnchor="middle"
        fill="var(--color-background)"
      >
        Strg
      </text>
      <text x="40" y="29" fontSize="11" fontWeight="700" textAnchor="middle" fill={BODY}>
        +
      </text>
      <rect x="46" y="14" width="16" height="20" rx="4" fill={ACCENT} />
      <text
        x="54"
        y="28"
        fontSize="10"
        fontWeight="700"
        textAnchor="middle"
        fill="var(--color-background)"
      >
        A
      </text>
    </g>
  );
}

/** Zusatztaste plus Maustaste: „Strg“, ein Plus und eine Maus mit leuchtender Taste. */
function KeyAndMouse() {
  return (
    <g>
      <rect x="1" y="14" width="24" height="20" rx="4" fill={ACCENT} />
      <text
        x="13"
        y="28"
        fontSize="9"
        fontWeight="700"
        textAnchor="middle"
        fill="var(--color-background)"
      >
        Strg
      </text>
      <text x="30" y="29" fontSize="11" fontWeight="700" textAnchor="middle" fill={BODY}>
        +
      </text>
      <g transform="translate(26 6) scale(0.8)">
        <Mouse lit="middleButton" />
      </g>
    </g>
  );
}

/** Uhr neben der rechten Taste: „halten“. */
function HoldClock() {
  return (
    <g>
      <circle
        cx="46"
        cy="12"
        r="8"
        fill="var(--color-background)"
        stroke={ACCENT}
        strokeWidth="2"
      />
      <path d="M46 7v5l3.5 2" fill="none" stroke={ACCENT} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

/** Kurze Striche an der rechten Taste: „einmal klicken“. */
function ClickRays() {
  return (
    <g stroke={ACCENT} strokeWidth="2.4" strokeLinecap="round">
      <path d="M39 6l4-3" />
      <path d="M41 12h5" />
      <path d="M39 18l4 3" />
    </g>
  );
}

/** Durchgestrichene Maus: kein zweiter Auslöser. */
function Crossed() {
  return (
    <path d="M8 40L40 8" stroke="var(--color-warning)" strokeWidth="3" strokeLinecap="round" />
  );
}

/**
 * Kleines Beispielbild neben einem Auslöser: zeigt, welche Maustaste oder Tastenkombination
 * gemeint ist. Rein zur Ansicht, darum ohne Beschriftung für Bildschirmleser (der Text steht daneben).
 */
export function TriggerPreview({ kind }: { readonly kind: TriggerKind }) {
  const { t } = useTranslation();
  return (
    <svg
      className="option-preview"
      viewBox="0 0 64 48"
      role="img"
      aria-label={t(`settings.preview.${kind}`)}
    >
      {kind === 'hotkey' && <Keys />}
      {kind === 'hotkeyMouse' && <KeyAndMouse />}
      {kind !== 'hotkey' && kind !== 'hotkeyMouse' && (
        <g transform="translate(8 0)">
          <Mouse lit={kind} />
          {kind === 'rightHold' && <HoldClock />}
          {kind === 'rightClick' && <ClickRays />}
          {kind === 'none' && <Crossed />}
        </g>
      )}
    </svg>
  );
}
