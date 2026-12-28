import { useTranslation } from 'react-i18next';

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Ein Kasten für eine Kategorie: ihr Name und darunter zwei Profile mit Namen. */
function CategoryBox({ x, y, width, height, name }: Box & { readonly name: string }) {
  const { t } = useTranslation();
  // In hohen Kästen haben die Zeilen mehr Luft, in flachen rücken sie zusammen.
  const tall = height > 60;
  const rowHeight = tall ? 18 : 11;
  const firstRow = y + (tall ? 26 : 18);

  return (
    <g>
      <rect className="layout-preview__box" x={x} y={y} width={width} height={height} rx="5" />
      <text className="layout-preview__title" x={x + 7} y={y + (tall ? 17 : 13)}>
        {name}
      </text>
      {[1, 2].map((number) => {
        const top = firstRow + (number - 1) * (rowHeight + 2);
        return (
          <g key={number}>
            <rect
              className="layout-preview__row"
              x={x + 5}
              y={top}
              width={width - 10}
              height={rowHeight}
              rx="3"
            />
            <text x={x + 10} y={top + rowHeight / 2} dominantBaseline="central">
              {t('settings.profiles.layout.sample', { number })}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Beispielbild zur Ansicht: zwei Kategorien, untereinander oder nebeneinander. */
export function ProfileLayoutPreview({ kind }: { readonly kind: 'stacked' | 'side' }) {
  const { t } = useTranslation();
  const boxes: readonly [Box, Box] =
    kind === 'stacked'
      ? [
          { x: 2, y: 2, width: 156, height: 47 },
          { x: 2, y: 55, width: 156, height: 47 },
        ]
      : [
          { x: 2, y: 2, width: 75, height: 100 },
          { x: 83, y: 2, width: 75, height: 100 },
        ];

  return (
    <svg
      className="layout-preview"
      viewBox="0 0 160 104"
      role="img"
      aria-label={t(`settings.preview.profile.${kind}`)}
    >
      <CategoryBox {...boxes[0]} name={t('settings.tray.sampleFirst')} />
      <CategoryBox {...boxes[1]} name={t('settings.tray.sampleSecond')} />
    </svg>
  );
}
