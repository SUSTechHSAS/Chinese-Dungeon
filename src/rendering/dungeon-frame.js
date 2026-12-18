import {
  prepareDungeonFrame,
  drawDungeonGrid,
  drawDungeonVignette,
  drawDungeonTextBoxes,
} from './dungeon-world.js';
import { drawDungeonMonsters } from './dungeon-monsters.js';
import { drawDungeonPets } from './dungeon-pets.js';
import { drawEditorSelection, drawEditorSpawn, drawEditorDrag } from './editor-overlays.js';
import { drawDungeonDeathMarkers } from './dungeon-death-markers.js';
import { drawDungeonRemotePlayers, drawDungeonPlayer, drawPartyChats } from './dungeon-players.js';

/** Ordered frame phases. The viewer position is captured before entity callbacks; state colors stay live. */
export function drawDungeonFrame(ports) {
  const frame = prepareDungeonFrame(ports);
  drawDungeonGrid(ports, frame);
  const viewer = drawDungeonVignette(ports);
  drawDungeonMonsters(ports, frame.缓冲区域);
  drawDungeonTextBoxes(ports, frame.文本框列表);
  drawDungeonPets(ports);
  drawEditorSelection(ports);
  drawEditorSpawn(ports);
  drawDungeonDeathMarkers(ports);
  if (ports.moveQueue.length > 0) {
    Reflect.apply(ports.effects.getDrawPath(ports.actor), undefined, [ports.moveQueue]);
  }
  drawEditorDrag(ports);
  drawDungeonRemotePlayers(ports);
  drawDungeonPlayer(ports, viewer);
  drawPartyChats(ports, viewer);
}
