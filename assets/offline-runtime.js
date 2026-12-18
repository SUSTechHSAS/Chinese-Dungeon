globalThis.ChineseDungeonOfflineAssets ??= {"gamePort":3000,"missingFonts":["FluentEmojiColor.ttf","AppleColorEmoji.woff"],"missingSounds":["ui_click.wav","player_move.wav","player_hit.wav","player_death.mp3","swing.wav","attack_hit.wav","monster_hit.wav","collect.wav","use_item.wav","equip.wav","open_bag.wav","close_bag.wav","stairs.wav","success.wav","error.wav","unlock.wav","teleport.wav"],"reportEndpoint":null};
// Present optional globals so the strict browser global proxy can use the bundled Socket.IO.
// Cloud workshop stays disabled; the production initialization retains local FileReader/import.
globalThis.io = null;
globalThis.supabase = null;
// Saved emoji preferences cannot enable a CDN that the offline client deliberately forbids.
{
  const assets = globalThis.ChineseDungeonOfflineAssets ?? {};
  const reported = new Set();
  const report = (entry) => {
    if (assets.reportEndpoint !== '/client-diagnostics') return;
    const body = JSON.stringify(entry);
    if (reported.has(body) || reported.size >= 16) return;
    reported.add(body);
    void globalThis
      .fetch('/client-diagnostics', {
        method: 'POST',
        credentials: 'omit',
        mode: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      .catch(() => {});
  };
  globalThis.ChineseDungeonOffline = Object.freeze({
    externalIcons: false,
    cloudWorkshop: false,
    gamePort: assets.gamePort ?? 3000,
    missingSounds: Object.freeze([...(assets.missingSounds ?? [])]),
    missingFonts: Object.freeze([...(assets.missingFonts ?? [])]),
    reportStateFailure(event, error) {
      // Only a failed public room/monster reference goes to this loopback entry;
      // never a packet, inventory, nickname, credential or private checkpoint.
      if (error?.challengeReference) report({ event, code: error.code, ...error.challengeReference });
    },
    reportStateApplied(event, gameState) {
      report({
        event,
        code: 'NETWORK_STATE_APPLIED',
        reason: gameState === '死亡界面' ? 'death-state-applied' : 'state-applied',
        reference: null,
        roomId: null,
        className: null,
      });
    },
  });
  delete globalThis.ChineseDungeonOfflineAssets;
}
