async function finish(api, s, readyOnly = false) {
  let v = await api(s, '/me/voyages', { ordinal: 1, kind: 'lesson' });
  while (v.status === 'active') {
    const scene = v.scene;
    let choice = {
      boat: 'teal',
      apple: 'merciful',
      arches: 'everyone',
      care: 'plaid',
      path: 'right',
      gratitude: 'food',
      meaning: 'merciful',
      mercy: 'everyone',
    }[scene];
    if (['sound', 'shells'].includes(scene))
      choice = (await api(s, '/me/voyages/' + v.id + '/shells/left')).cue === 'rain-ar' ? 'right' : 'left';
    v = (
      await api(s, '/me/voyages/' + v.id + '/actions', {
        scene,
        kind: choice ? 'confirm' : 'advance',
        actionId: crypto.randomUUID(),
        expectedVersion: v.version,
        choice,
      })
    ).voyage;
  }
  if (readyOnly) return;
  await api(s, '/me/voyages/' + v.id + '/complete', { expectedVersion: v.version });
}
module.exports = { finish };
