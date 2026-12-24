import { messages } from './messages';

const text = messages.already;

/** Stands in if the code for `AlreadyIn` is lost: who is signed in, and the way on. */
export function AlreadyInPlain({ name, next }: { name: string; next: string }) {
  return (
    <>
      <h1>{text.title(name)}</h1>
      <p>
        <a href={next}>{text.onward}</a>
      </p>
    </>
  );
}
