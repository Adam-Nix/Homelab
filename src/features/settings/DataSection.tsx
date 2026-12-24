import { useMutation } from '@tanstack/react-query';
import { browserApi } from '~/api/browser-client';
import { Button } from '~/components/Button';
import { Hint } from '~/components/Notice';
import { describeError } from '../auth/describe-error';
import { downloadJson, exportName } from './export-file';
import { messages } from './messages';
import { Section, Status } from './Section';

const text = messages.data;

export function DataSection() {
  const save = useMutation({
    mutationFn: async () => {
      const { data } = await (await browserApi()).exportAccount();
      const name = exportName(data.settings.handle, data.exportedAt);
      downloadJson(name, data);
      return name;
    },
  });

  return (
    <Section id="data" title={text.title}>
      <p>{text.lead}</p>
      <Button icon="download" busy={save.isPending} onClick={() => save.mutate()}>
        {text.export}
      </Button>
      {save.error && <Hint tone="error">{describeError(save.error)}</Hint>}
      <Status>{save.data && text.done(save.data)}</Status>
    </Section>
  );
}
