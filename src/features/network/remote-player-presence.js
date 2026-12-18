export function selectRemotePlayers(records, getLocalPlayerId) {
  return records.filter((player) => player.id !== getLocalPlayerId());
}

export function applyRemotePlayerMovement(ports, data) {
  const existing = ports.players.find((player) => player.id === data.id);
  if (existing) {
    existing.x = data.x;
    existing.y = data.y;
  } else {
    ports.players.push(data);
  }
}
