import { Card, Screen, T } from '../components/ui';
import { PRIVACY_SECTIONS, PRIVACY_UPDATED } from '../content/legal';
import { space } from '../theme/tokens';

export default function Privacy() {
  return (
    <Screen>
      <T kind="caption" style={{ marginBottom: space.md }}>{`Last updated ${PRIVACY_UPDATED}`}</T>
      {PRIVACY_SECTIONS.map((s) => (
        <Card key={s.title}>
          <T kind="heading" style={{ fontSize: 16, marginBottom: space.xs }}>
            {s.title}
          </T>
          <T kind="secondary">{s.body}</T>
        </Card>
      ))}
    </Screen>
  );
}
