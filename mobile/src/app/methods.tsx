import { Banner, Card, Screen, T } from '../components/ui';
import { DISCLAIMER } from '../content/legal';
import { METHODS } from '../content/methods';
import { space } from '../theme/tokens';

export default function Methods() {
  return (
    <Screen>
      <T kind="secondary" style={{ marginBottom: space.md }}>
        Each factor multiplies your even pace. The split table shows exactly how many seconds each one adds or removes.
      </T>
      {METHODS.map((m) => (
        <Card key={m.title}>
          <T kind="heading" style={{ fontSize: 17, marginBottom: space.xs }}>
            {m.title}
          </T>
          <T kind="secondary">{m.body}</T>
          {m.source ? (
            <T kind="caption" style={{ marginTop: space.sm }}>
              {`Source: ${m.source}`}
            </T>
          ) : null}
        </Card>
      ))}
      <Banner kind="info" title="Not medical advice">
        {DISCLAIMER}
      </Banner>
    </Screen>
  );
}
