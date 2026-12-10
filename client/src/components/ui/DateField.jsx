import { useEffect, useId, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pa'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const pad = (n) => String(n).padStart(2, '0');
const toValue = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const startOfDay = (date) => { const d = new Date(date); d.setHours(0, 0, 0, 0); return d; };
const sameDay = (a, b) => !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function parseValue(value) {
  if (!value) return null;
  const [y, m, d] = String(value).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatDisplay(value) {
  const date = parseValue(value);
  return date ? `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}` : '';
}

/*
  Brand-styled stand-in for <input type="date">: the browser draws that
  input's calendar itself (closed shadow DOM), so it can't be restyled.
  Keeps the same contract (value, onChange(event), min, max, aria-label,
  placeholder, disabled — all yyyy-mm-dd strings) so it drops in in place of
  the native input without any caller's handler changing.
*/
export default function DateField({
  value, onChange, min, max, placeholder = 'gg.aa.yyyy', className = '', disabled = false,
  required, // eslint-disable-line no-unused-vars -- meaningless on a button trigger, kept out of ...rest so it never reaches the DOM
  ...rest
}) {
  const id = useId();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const selected = parseValue(value);
  const minDate = parseValue(min);
  const maxDate = parseValue(max);
  const [cursor, setCursor] = useState(() => selected || new Date());

  useEffect(() => {
    if (open) setCursor(selected || new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => { if (!rootRef.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const isDisabled = (date) => {
    const day = startOfDay(date);
    if (minDate && day < startOfDay(minDate)) return true;
    if (maxDate && day > startOfDay(maxDate)) return true;
    return false;
  };

  function fire(nextValue) {
    onChange?.({ target: { value: nextValue } });
  }

  function choose(date) {
    if (isDisabled(date)) return;
    fire(toValue(date));
    setOpen(false);
  }

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7; // week starts Monday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = startOffset; i > 0; i -= 1) cells.push({ date: new Date(year, month, 1 - i), outside: true });
  for (let d = 1; d <= daysInMonth; d += 1) cells.push({ date: new Date(year, month, d), outside: false });
  for (let d = 1; cells.length % 7 !== 0; d += 1) cells.push({ date: new Date(year, month + 1, d), outside: true });

  const today = startOfDay(new Date());

  return (
    <div ref={rootRef} className={`dfField ${open ? 'open' : ''} ${disabled ? 'disabled' : ''} ${className}`}>
      <button
        type="button"
        className="dfTrigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen((current) => !current)}
        {...rest}
      >
        <Calendar className="dfIcon" aria-hidden="true" />
        <span className={`dfValue ${selected ? '' : 'placeholder'}`}>{selected ? formatDisplay(value) : placeholder}</span>
      </button>

      {open && (
        <div id={`${id}-panel`} className="dfPanel" role="dialog" aria-label="Takvim">
          <div className="dfHeader">
            <button type="button" className="dfNav" aria-label="Önceki ay" onClick={() => setCursor(new Date(year, month - 1, 1))}>
              <ChevronLeft aria-hidden="true" />
            </button>
            <span className="dfMonth">{MONTHS[month]} {year}</span>
            <button type="button" className="dfNav" aria-label="Sonraki ay" onClick={() => setCursor(new Date(year, month + 1, 1))}>
              <ChevronRight aria-hidden="true" />
            </button>
          </div>

          <div className="dfWeekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>

          <div className="dfGrid">
            {cells.map(({ date, outside }) => (
              <button
                type="button"
                key={toValue(date)}
                className={`dfDay ${outside ? 'outside' : ''} ${sameDay(date, selected) ? 'selected' : ''} ${sameDay(date, today) ? 'today' : ''}`}
                disabled={isDisabled(date)}
                aria-current={sameDay(date, today) ? 'date' : undefined}
                aria-pressed={sameDay(date, selected)}
                onClick={() => choose(date)}
              >
                {date.getDate()}
              </button>
            ))}
          </div>

          <div className="dfFooter">
            <button type="button" className="dfLink" onClick={() => { fire(''); setOpen(false); }}>Temizle</button>
            <button type="button" className="dfLink" disabled={isDisabled(today)} onClick={() => choose(today)}>Bugün</button>
          </div>
        </div>
      )}
    </div>
  );
}
