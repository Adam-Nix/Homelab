import { TextArea } from '~/components/Field';
import { messages } from './messages';

const limit = 280;
const marks = [0, 10, 25, 50];
const text = messages.note;

interface NoteFieldProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string | null;
  error?: string | null;
}

/** The note with its counter. The count is only spoken as the room runs out. */
export function NoteField({ label = text.label, value, onChange, hint, error }: NoteFieldProps) {
  const left = limit - value.length;
  const mark = marks.find((at) => left <= at);
  return (
    <div>
      <TextArea
        label={label}
        value={value}
        maxLength={limit}
        onChange={(event) => onChange(event.target.value)}
        hint={[text.count(value.length), hint].filter(Boolean).join('. ')}
        error={error}
      />
      {/* The wording only changes when a mark is passed, so typing stays quiet. */}
      <p role="status" className="visuallyHidden">
        {mark === undefined ? '' : text.left(mark)}
      </p>
    </div>
  );
}
