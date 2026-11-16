import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Banner, Button, Screen, T } from '../components/ui';
import { GpxError, courseFromGpxText } from '../course/gpx';
import { readPickedText } from '../course/readFile';
import { setPendingCourse } from '../storage/pendingImport';
import { usePalette } from '../storage/store';
import { space } from '../theme/tokens';

/** Receives a GPX file from another app and turns it into a new plan. */
export default function ImportScreen() {
  const { uri, share } = useLocalSearchParams<{ uri?: string; share?: string }>();
  const p = usePalette();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let fileUri = uri ? decodeURIComponent(uri) : null;
        let name: string | null = fileUri ? decodeURIComponent(fileUri.split('/').pop() ?? '') : null;
        if (!fileUri && share) {
          const payloads = await Sharing.getResolvedSharedPayloadsAsync();
          const file = payloads.find((x) => x.contentUri && x.contentType !== 'text');
          if (!file || !file.contentUri) throw new GpxError('no-points', 'Nothing usable was shared. Share a .gpx file.');
          fileUri = file.contentUri;
          name = file.originalName;
        }
        if (!fileUri) throw new GpxError('not-gpx', 'No file was received.');
        const text = await readPickedText({ uri: fileUri, name: name ?? 'course.gpx', lastModified: Date.now() });
        const course = courseFromGpxText(text, name && /\.gpx$/i.test(name) ? name : null);
        if (share) Sharing.clearSharedPayloads();
        setPendingCourse(course);
        if (alive) router.replace('/');
      } catch (e) {
        console.warn('[GPX open-with]', e);
        if (alive)
          setError(
            e instanceof GpxError
              ? `${e.message} In your trail app, export the route as a .gpx file and share it to TerraPace again.`
              : `This file could not be read.\n\nDetails: ${e instanceof Error ? e.message : String(e)}`,
          );
      }
    })();
    return () => {
      alive = false;
    };
  }, [uri, share]);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Import GPX' }} />
      {error ? (
        <>
          <Banner title="Couldn't import that file">{error}</Banner>
          <Button title="Back to plans" onPress={() => router.replace('/')} />
        </>
      ) : (
        <View style={{ alignItems: 'center', paddingTop: space.xxl }}>
          <ActivityIndicator color={p.accentText} size="large" />
          <T kind="secondary" style={{ marginTop: space.md }}>
            Reading your course…
          </T>
        </View>
      )}
    </Screen>
  );
}
