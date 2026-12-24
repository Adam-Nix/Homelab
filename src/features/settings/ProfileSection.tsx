import { type SubmitEvent, useRef, useState } from 'react';
import type { Settings } from '~/api/contract/account';
import { Button } from '~/components/Button';
import { TextArea, TextField } from '~/components/Field';
import { Hint } from '~/components/Notice';
import { describeError } from '../auth/describe-error';
import { ErrorSummary, type FieldError } from '../auth/ErrorSummary';
import { messages } from './messages';
import { PrivacyWarning, looksPrivate, looksSecret, secretMessage } from './privacy';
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

  const length = displayName.trim().length;
  const nameError = attempt > 0 && (length < 2 || length > 40) ? text.nameError : null;
  const bioError = looksSecret(save.error) ? secretMessage : null;
  const errors: FieldError[] = [
    ...(nameError ? [{ name: 'displayName', message: nameError }] : []),
    ...(bioError ? [{ name: 'bio', message: bioError }] : []),
  ];

  const send = (accept: boolean) =>
    save.mutate({ displayName, bio, ...(accept ? { acceptPrivacyWarning: true } : {}) });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setAttempt((count) => count + 1);
    if (length >= 2 && length <= 40) send(false);
  }

  return (
    <Section id="profile" title={text.title}>
      <form ref={form} onSubmit={submit} noValidate>
        <ErrorSummary errors={errors} form={form} attempt={attempt} />
        <TextField
          label={text.name}
          name="displayName"
          autoComplete="nickname"
          maxLength={40}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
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
        <p>
          {text.handle}: <span className={styles.handle}>@{settings.handle}</span>. {text.handleWhy}
        </p>
        {looksPrivate(save.error) && <PrivacyWarning busy={save.isPending} onAccept={() => send(true)} />}
        {save.error && !looksPrivate(save.error) && !bioError && (
          <Hint tone="error">{describeError(save.error)}</Hint>
        )}
        <Button type="submit" look="main" busy={save.isPending}>
          {text.save}
        </Button>
        <Status>{save.isSuccess && messages.saved}</Status>
      </form>
    </Section>
  );
}
