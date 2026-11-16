import { APP_NAME, SUPPORT_EMAIL } from '../config';

export const DISCLAIMER =
  `${APP_NAME} gives pacing estimates, not medical advice. The adjustments are based on published research and coaching rules of thumb, ` +
  'but every runner and every day is different. Listen to your body, slow down or stop if you feel unwell, and check with a doctor ' +
  'before hard training or racing in heat or at altitude. Watch where you are going — don\'t look at your phone in traffic or on technical ground.';

export const PRIVACY_UPDATED = '16 November 2026';

/** Plain-language privacy policy; the same text is published at PRIVACY_POLICY_URL (docs/privacy-policy.md). */
export const PRIVACY_SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Summary',
    body: `${APP_NAME} does not collect, store on a server, sell or share any personal data. There are no accounts, no ads, no analytics and no tracking.`,
  },
  {
    title: 'Data on your phone',
    body: 'Your race plans, imported course profiles and settings are saved only on your phone, in the app\'s private storage. Deleting the app, or using "Delete all data" in Settings, removes them.',
  },
  {
    title: 'Location',
    body: `${APP_NAME} asks for your location only when you start a run, and only while the app is open. It is used on your phone to measure distance and pace during that run. Location is never sent to us or anyone else, and it is not saved after the run ends.`,
  },
  {
    title: 'Files you import',
    body: 'When you import a GPX file — from the file picker or by sharing it to TerraPace from another app — it is read on your phone. A simplified copy of the route (one point about every 50 m: position and elevation) is saved with your plan, only on this phone, so that it can be exported again as a course file. It is never uploaded.',
  },
  {
    title: 'Files you export',
    body: 'When you export a course (GPX or FIT), TerraPace creates the file on your phone and opens your phone’s share menu. The file goes only where you choose to send it, for example your own Google Drive or email.',
  },
  {
    title: 'Internet',
    body: `${APP_NAME} works offline and does not send data over the internet.`,
  },
  {
    title: 'Children',
    body: `${APP_NAME} is not directed at children under 13 and does not knowingly collect any data from anyone.`,
  },
  {
    title: 'Changes and contact',
    body: `If this policy changes, the new version will be published here with a new date.${SUPPORT_EMAIL ? ` Questions: ${SUPPORT_EMAIL}.` : ''}`,
  },
];
