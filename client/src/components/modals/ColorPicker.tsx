import { useRef } from 'react';

const PALETTE = [
  '#ef4444', '#f97316', '#f59e0b', '#eab308',
  '#84cc16', '#22c55e', '#10b981', '#14b8a6',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#a855f7', '#ec4899', '#f43f5e', '#6b7280',
];

interface Props {
  value: string;
  onChange: (color: string) => void;
}

export function ColorPicker({ value, onChange }: Props) {
  const nativeRef = useRef<HTMLInputElement>(null);

  const handleHexInput = (raw: string) => {
    const v = raw.startsWith('#') ? raw : `#${raw}`;
    if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v);
  };

  return (
    <div className="cpicker">
      <div className="cpicker-swatches">
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            className={`cpicker-swatch ${c === value ? 'selected' : ''}`}
            style={{ background: c }}
            onClick={() => onChange(c)}
            title={c}
          />
        ))}
      </div>

      <div className="cpicker-custom">
        <div
          className="cpicker-preview"
          style={{ background: value }}
          onClick={() => nativeRef.current?.click()}
          title="Choose custom color"
        />
        <input
          ref={nativeRef}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="sr-only"
        />
        <input
          type="text"
          defaultValue={value}
          key={value}
          onBlur={(e) => handleHexInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleHexInput(e.currentTarget.value); }}
          className="cpicker-hex"
          placeholder="#000000"
          maxLength={7}
          spellCheck={false}
        />
      </div>
    </div>
  );
}
