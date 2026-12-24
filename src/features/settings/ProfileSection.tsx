import { useHydrated } from '~/components/hydration';
import { type SubmitEvent, useRef, useState } from 'react';
import type { Settings } from '~/api/contract/account';
import { Button } from '~/components/Button';
import { TextArea, TextField } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { ProblemHint } from '../auth/ProblemHint';
import { useFocusNext } from '../auth/use-focus-next';
import { ErrorSummary, type FieldError } from '../auth/ErrorSummary';
import { messages } from './messages';
import { SaveAnyway } from '../privacy-check/PrivacyNotice';
import { usePrivacyCheck } from '../privacy-check/use-privacy-check';
import { Section, Status } from './Section';
import styles from './settings.module.css';
import { useSaveSettings } from './use-save-settings';

const text = messages.profile;

export function ProfileSection({ settings }: { settings: Settings }) {
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [bio, setBio] = useState(settings.bio);
  const [attempt, setAttempt] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const save = useSaveSettings();
  const hydrated = useHydrated();
  const focusNext = useFocusNext();
  const privacy = usePrivacyCheck(displayName, bio);

  const length = displayName.trim().length;
  const nameError = attempt > 0 && (length < 2 || length > 40) ? text.nameError : null;
  const bioError = privacy.error;
  const errors: FieldError[] = [
    ...(nameError ? [{ name: 'displayName', message: nameError }] : []),
    ...(bioError ? [{ name: 'bio', message: bioError }] : []),
  ];

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setAttempt((count) => count + 1);
    if (length < 2 || length > 40) return;
    privacy
      .save((acceptPrivacyWarning) => save.mutateAsync({ displayName, bio, acceptPrivacyWarning }))
      // Anything but a privacy refusal is shown from `save.error` below.
      .catch(() => undefined);
  }

  return (
    <Section id="profile" title={text.title}>
      <form ref={form} method="post" onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} form={form} attempt={attempt} />
        <TextField
          label={text.name}
          name="displayName"
          autoComplete="nickname"
          maxLength={40}
          value={displayName}
          onChange={(event) => {
            setDisplayName(event.target.value);
            // "Saved" is no longer true of what is in the field.
            save.reset();
          }}
          error={nameError}
        />
        <TextArea
          label={text.bio}
          hint={text.bioHint}
          name="bio"
          maxLength={400}
          value={bio}
          onChange={(event) => {
            setBio(event.target.value);
            // What was said about the old text no longer applies.
            save.reset();
          }}
          error={bioError}
        />
        {privacy.hint && <Hint tone="warning">{privacy.hint}</Hint>}
        <p>
          {text.handle}: <span className={styles.handle}>@{settings.handle}</span>. {text.handleWhy}
        </p>
        {save.error && !bioError && <ProblemHint error={save.error} />}
        <SaveAnyway
          privacy={privacy}
          busy={save.isPending}
          onSaved={() => focusNext(() => form.current?.querySelector('button[type="submit"]'))}
        />
        <Button type="submit" look="main" busy={save.isPending} disabled={!hydrated}>
          {text.save}
        </Button>
        <Status>{save.isSuccess && messages.saved}</Status>
      </form>
    </Section>
  );
}
