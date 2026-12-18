import { createPlayerAttributes } from '../../state/defaults.js';
import { isActorContext, markActorContext } from '../../core/actor-identity.js';
import { assignItemTargetHandler } from './item-targeting.js';

/** Identify real execution contexts without probing arbitrary entity getters. */
export function isPlayerContext(value) {
  return isActorContext(value);
}

/** Fields migrated to explicit ownership, not a complete multiplayer save schema. */
export const playerContextFields = Object.freeze([
  'position',
  'playerAnimation',
  'attributes',
  'initialAttributes',
  'permanentBuffs',
  'inventory',
  'equipment',
  'statuses',
  'petStatuses',
  'activeScrolls',
  'itemTargetHandler',
  'activePets',
  'summons',
  'profession',
  'equipmentCapacity',
  'totalTurns',
  'visitedRooms',
  'distanceMap',
  'trackingMonsterCount',
  'isGrappling',
  'movementHistory',
  'lastMoveDirection',
  'grappleTimer',
  'spawnPosition',
  'deathCount',
  'totalDamageTaken',
  'lastDeath',
  'checkpoint',
  'revealedCells',
  'isPlacingObstacle',
  'inventoryCapacity',
  'equipmentPage',
  'equipmentPageSize',
  'equipmentPageLimit',
  'isResting',
  'isTeleporting',
  'teleportPoints',
]);

export function createPlayerState() {
  return {
    position: { x: 0, y: 0 },
    playerAnimation: { 正在动画: false },
    attributes: createPlayerAttributes(),
    initialAttributes: createPlayerAttributes(),
    permanentBuffs: { 已获得效果: new Set() },
    inventory: new Map(),
    equipment: new Map(),
    statuses: [],
    petStatuses: new Map(),
    activeScrolls: new Set(),
    itemTargetHandler: null,
    activePets: [],
    summons: [],
    profession: null,
    equipmentCapacity: 8,
    totalTurns: 0,
    visitedRooms: new Set(),
    distanceMap: [],
    trackingMonsterCount: 0,
    isGrappling: false,
    movementHistory: [],
    lastMoveDirection: null,
    grappleTimer: null,
    spawnPosition: { x: 0, y: 0 },
    deathCount: 0,
    totalDamageTaken: 0,
    lastDeath: null,
    checkpoint: false,
    revealedCells: new Set(),
    isPlacingObstacle: false,
    inventoryCapacity: 12,
    equipmentPage: 0,
    equipmentPageSize: 7,
    equipmentPageLimit: 3,
    isResting: false,
    isTeleporting: false,
    teleportPoints: [],
  };
}

/** Stable identity over live fields; replacing a Map or attributes never leaves stale captures. */
export function createPlayerContext(id, state = createPlayerState()) {
  if (typeof id !== 'string' || !id.trim()) throw new TypeError('Player ID must be a non-empty string');
  // Keep each backing access live, but give hot rule guards a fixed key to specialize.
  // Explicit strict setters also preserve failed-write errors in the non-strict IIFE build.
  const actor = {
    id,
    get position() {
      return state.position;
    },
    set position(value) {
      'use strict';
      state.position = value;
    },
    get playerAnimation() {
      return state.playerAnimation;
    },
    set playerAnimation(value) {
      'use strict';
      state.playerAnimation = value;
    },
    get attributes() {
      return state.attributes;
    },
    set attributes(value) {
      'use strict';
      state.attributes = value;
    },
    get initialAttributes() {
      return state.initialAttributes;
    },
    set initialAttributes(value) {
      'use strict';
      state.initialAttributes = value;
    },
    get permanentBuffs() {
      return state.permanentBuffs;
    },
    set permanentBuffs(value) {
      'use strict';
      state.permanentBuffs = value;
    },
    get inventory() {
      return state.inventory;
    },
    set inventory(value) {
      'use strict';
      state.inventory = value;
    },
    get equipment() {
      return state.equipment;
    },
    set equipment(value) {
      'use strict';
      state.equipment = value;
    },
    get statuses() {
      return state.statuses;
    },
    set statuses(value) {
      'use strict';
      state.statuses = value;
    },
    get petStatuses() {
      return state.petStatuses;
    },
    set petStatuses(value) {
      'use strict';
      state.petStatuses = value;
    },
    get activeScrolls() {
      return state.activeScrolls;
    },
    set activeScrolls(value) {
      'use strict';
      state.activeScrolls = value;
    },
    get itemTargetHandler() {
      return state.itemTargetHandler;
    },
    set itemTargetHandler(value) {
      'use strict';
      assignItemTargetHandler(state, 'itemTargetHandler', value);
    },
    get activePets() {
      return state.activePets;
    },
    set activePets(value) {
      'use strict';
      state.activePets = value;
    },
    get summons() {
      return state.summons;
    },
    set summons(value) {
      'use strict';
      state.summons = value;
    },
    get profession() {
      return state.profession;
    },
    set profession(value) {
      'use strict';
      state.profession = value;
    },
    get equipmentCapacity() {
      return state.equipmentCapacity;
    },
    set equipmentCapacity(value) {
      'use strict';
      state.equipmentCapacity = value;
    },
    get totalTurns() {
      return state.totalTurns;
    },
    set totalTurns(value) {
      'use strict';
      state.totalTurns = value;
    },
    get visitedRooms() {
      return state.visitedRooms;
    },
    set visitedRooms(value) {
      'use strict';
      state.visitedRooms = value;
    },
    get distanceMap() {
      return state.distanceMap;
    },
    set distanceMap(value) {
      'use strict';
      state.distanceMap = value;
    },
    get trackingMonsterCount() {
      return state.trackingMonsterCount;
    },
    set trackingMonsterCount(value) {
      'use strict';
      state.trackingMonsterCount = value;
    },
    get isGrappling() {
      return state.isGrappling;
    },
    set isGrappling(value) {
      'use strict';
      state.isGrappling = value;
    },
    get movementHistory() {
      return state.movementHistory;
    },
    set movementHistory(value) {
      'use strict';
      state.movementHistory = value;
    },
    get lastMoveDirection() {
      return state.lastMoveDirection;
    },
    set lastMoveDirection(value) {
      'use strict';
      state.lastMoveDirection = value;
    },
    get grappleTimer() {
      return state.grappleTimer;
    },
    set grappleTimer(value) {
      'use strict';
      state.grappleTimer = value;
    },
    get spawnPosition() {
      return state.spawnPosition;
    },
    set spawnPosition(value) {
      'use strict';
      state.spawnPosition = value;
    },
    get deathCount() {
      return state.deathCount;
    },
    set deathCount(value) {
      'use strict';
      state.deathCount = value;
    },
    get totalDamageTaken() {
      return state.totalDamageTaken;
    },
    set totalDamageTaken(value) {
      'use strict';
      state.totalDamageTaken = value;
    },
    get lastDeath() {
      return state.lastDeath;
    },
    set lastDeath(value) {
      'use strict';
      state.lastDeath = value;
    },
    get checkpoint() {
      return state.checkpoint;
    },
    set checkpoint(value) {
      'use strict';
      state.checkpoint = value;
    },
    get revealedCells() {
      return state.revealedCells;
    },
    set revealedCells(value) {
      'use strict';
      state.revealedCells = value;
    },
    get isPlacingObstacle() {
      return state.isPlacingObstacle;
    },
    set isPlacingObstacle(value) {
      'use strict';
      state.isPlacingObstacle = value;
    },
    get inventoryCapacity() {
      return state.inventoryCapacity;
    },
    set inventoryCapacity(value) {
      'use strict';
      state.inventoryCapacity = value;
    },
    get equipmentPage() {
      return state.equipmentPage;
    },
    set equipmentPage(value) {
      'use strict';
      state.equipmentPage = value;
    },
    get equipmentPageSize() {
      return state.equipmentPageSize;
    },
    set equipmentPageSize(value) {
      'use strict';
      state.equipmentPageSize = value;
    },
    get equipmentPageLimit() {
      return state.equipmentPageLimit;
    },
    set equipmentPageLimit(value) {
      'use strict';
      state.equipmentPageLimit = value;
    },
    get isResting() {
      return state.isResting;
    },
    set isResting(value) {
      'use strict';
      state.isResting = value;
    },
    get isTeleporting() {
      return state.isTeleporting;
    },
    set isTeleporting(value) {
      'use strict';
      state.isTeleporting = value;
    },
    get teleportPoints() {
      return state.teleportPoints;
    },
    set teleportPoints(value) {
      'use strict';
      state.teleportPoints = value;
    },
  };
  markActorContext(actor);
  return Object.freeze(actor);
}
