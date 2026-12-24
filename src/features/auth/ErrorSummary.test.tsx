import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { ErrorSummary, type FieldError } from './ErrorSummary';

function Form({ errors }: { errors: FieldError[] }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form}>
      <ErrorSummary errors={errors} form={form} attempt={1} />
      <label>
        Handle <input name="handle" />
      </label>
    </form>
  );
}

describe('ErrorSummary', () => {
  it('takes focus and leads to the field', async () => {
    const user = userEvent.setup();
    render(<Form errors={[{ name: 'handle', message: 'Choose another handle.' }]} />);
    expect(screen.getByRole('alert')).toHaveFocus();
    await user.click(screen.getByRole('link', { name: 'Choose another handle.' }));
    expect(screen.getByRole('textbox', { name: 'Handle' })).toHaveFocus();
  });

  it('shows nothing when all is well', () => {
    render(<Form errors={[]} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
