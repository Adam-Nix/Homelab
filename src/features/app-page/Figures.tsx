import { Link } from 'react-router';
import type { AppPage, AppRef } from '~/api/contract/catalogue';
import { reasonNames } from '~/messages/vocabulary';
import styles from './Figures.module.css';
import { PatchPanel } from './PatchPanel';
import { Blocks, UnitBars, blockSize, blocksFor } from './UnitBars';
import { messages } from './messages';

const text = messages.figures;

const appLink = (app: AppRef) => (app.slug ? <Link to={`/apps/${app.slug}`}>{app.name}</Link> : app.name);

const figureNames = ['racks', 'oftenWith', 'movedFrom', 'movedTo', 'stopReasons'] as const;

/** Every number here comes from many racks. Those without enough behind them are named once. */
export function Figures({ page }: { page: AppPage }) {
  const { app, racks, oftenWith, movedFrom, movedTo, stopReasons } = page;
  const withheld = figureNames.flatMap((name) => {
    const figure = page[name];
    return figure.status === 'ok' ? [] : [{ name, minimum: figure.minimum }];
  });
  const [first] = withheld;
  const from = movedFrom.status === 'ok' ? movedFrom : null;
  const to = movedTo.status === 'ok' ? movedTo : null;

  return (
    <section className={styles.figures} aria-labelledby="figures">
      <h2 id="figures">{text.title}</h2>
      {first && withheld.length === figureNames.length ? (
        <div className={styles.figure}>
          <p>
            <strong>{text.none}</strong> {text.why(first.minimum)}
          </p>
        </div>
      ) : (
        <>
          {racks.status === 'ok' && (
            <div className={styles.figure}>
              <h3>{text.racksTitle}</h3>
              <p className={styles.number}>
                <strong>{racks.value}</strong> {messages.runs(racks.value)}
              </p>
              <Blocks filled={blocksFor(racks.value, blockSize(racks.value, 40))} />
              <p className={styles.legend}>{text.block(blockSize(racks.value, 40))}</p>
            </div>
          )}
          {oftenWith.status === 'ok' && (
            <div className={styles.figure}>
              <h3>{text.oftenWith}</h3>
              {oftenWith.items.length === 0 ? (
                <p>{text.nothing}</p>
              ) : (
                <UnitBars
                  basis={oftenWith.basis}
                  describe={text.ofRacks}
                  legend={text.block}
                  bars={oftenWith.items.map(({ app: other, racks: count }) => ({
                    key: other.id,
                    label: appLink(other),
                    count,
                  }))}
                />
              )}
            </div>
          )}
          {stopReasons.status === 'ok' && (
            <div className={styles.figure}>
              <h3>{text.stopReasons}</h3>
              {stopReasons.items.length === 0 ? (
                <p>{text.nothing}</p>
              ) : (
                <UnitBars
                  basis={stopReasons.basis}
                  describe={text.ofPeople}
                  legend={text.personBlock}
                  bars={stopReasons.items.map(({ reason, people }) => ({
                    key: reason,
                    label: reasonNames[reason],
                    count: people,
                  }))}
                />
              )}
            </div>
          )}
          {(from ?? to) && (
            <div className={styles.moves}>
              <h3>{text.moves}</h3>
              <PatchPanel name={app.name} from={from} to={to} />
            </div>
          )}
          {first && (
            <p className={styles.withheld}>
              {text.withheld(
                new Intl.ListFormat('en-GB').format(withheld.map(({ name }) => text.names[name])),
                first.minimum,
              )}
            </p>
          )}
        </>
      )}
    </section>
  );
}
