import { mergeRemotePlayers } from './party.js';
import { REMOTE_MOVE_MS, visualPosition } from '../../rendering/party-view.js';

const text = (value, limit = 256) => typeof value === 'string' && value.length > 0 && value.length <= limit;
const color = (value) =>
  typeof value === 'string' &&
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value);
const coordinate = (value) => Number.isSafeInteger(value) && value >= 0;
const kinds = ['宠物', '马', '熊猫', '火蜥蜴', '水母', '小书魔'];
const motions = new WeakMap();

/** Public label only. Invalid types still reach wire validation unchanged; private names stay whole. */
export function publicPetNamePreview(name) {
  if (typeof name !== 'string' || name.length <= 256) return name;
  let preview = name.slice(0, 255);
  const last = preview.charCodeAt(preview.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) preview = preview.slice(0, -1);
  return preview + '…';
}

/** Public appearance only: never item records, callbacks, private equipment or exploration. */
export function isPublicPetRecord(value) {
  return (
    value != null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    text(value.id) &&
    text(value.name) &&
    kinds.includes(value.kind) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    Number.isSafeInteger(value.floor) &&
    Number.isFinite(value.health) &&
    value.health >= 0 &&
    Number.isFinite(value.maximumHealth) &&
    value.maximumHealth > 0 &&
    color(value.color) &&
    (value.status == null ||
      (text(value.status.type, 64) &&
        text(value.status.icon, 32) &&
        color(value.status.color) &&
        Object.keys(value.status).every((key) => ['type', 'icon', 'color'].includes(key)))) &&
    Object.keys(value).every((key) =>
      ['id', 'name', 'kind', 'x', 'y', 'floor', 'health', 'maximumHealth', 'color', 'status'].includes(key),
    )
  );
}

export function isPublicPetList(value) {
  return (
    Array.isArray(value) &&
    value.length <= 64 &&
    value.every(isPublicPetRecord) &&
    new Set(value.map((pet) => pet.id)).size === value.length
  );
}

/** A public roster describes this published floor, not a second executable world. */
export function validatePublicPetWorld(players, world) {
  for (const player of players ?? [])
    for (const pet of player.pets ?? []) {
      if (pet.floor !== world.当前层数 || pet.x >= world.地牢大小 || pet.y >= world.地牢大小)
        throw new TypeError('Public pet is outside the published floor');
    }
}

function mergePets(previous, records, now) {
  const nextById = new Map(records.map((pet) => [pet.id, pet]));
  const old = (previous ?? [])
    .filter((pet) => {
      const next = nextById.get(pet.id);
      return next && next.floor === pet.floor && next.kind === pet.kind;
    })
    .map((pet) => motions.get(pet) ?? pet);
  const positions = mergeRemotePlayers(old, records, now);
  return records.map((data, index) => {
    const pet = { ...data, status: data.status ? { ...data.status } : null };
    motions.set(pet, positions[index]);
    return pet;
  });
}

/** Keep interpolation metadata out of the wire DTO, and never glide across an ownership change. */
export function mergePublicPlayerPets(previous, records, now) {
  const byId = new Map((previous ?? []).map((player) => [player.id, player]));
  return records.map((player) =>
    player.pets === undefined
      ? player
      : {
          ...player,
          pets: mergePets(byId.get(player.id)?.pets, player.pets, now),
        },
  );
}

export function publicPetVisualPosition(pet, now) {
  return visualPosition(motions.get(pet) ?? pet, now);
}

/** Only an existing private presentation trajectory can request another frame. */
export function isPublicPetGliding(pet, now, onScreen) {
  const motion = motions.get(pet);
  if (!motion) return false;
  const duration = motion.glideMs ?? motion.easeMs ?? REMOTE_MOVE_MS;
  const elapsed = now - motion.movedAt;
  return (
    Number.isFinite(now) &&
    Number.isFinite(motion.movedAt) &&
    Number.isFinite(motion.fromX) &&
    Number.isFinite(motion.fromY) &&
    Number.isFinite(duration) &&
    duration > 0 &&
    elapsed >= 0 &&
    elapsed < duration &&
    (!onScreen || onScreen(motion.x, motion.y, motion.fromX, motion.fromY))
  );
}
