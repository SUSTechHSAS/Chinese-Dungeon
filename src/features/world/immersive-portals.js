export function getDefaultImmersivePortalId(configuration, ports) {
  return configuration?.传送门ID ?? ports.world.portals.slice(-1)[0]?.自定义数据?.get('传送门ID') ?? 0;
}

/** Traverse linked portals and project reachable cells into the current view. */
export function processImmersivePortals(actor, ports) {
  if (ports.world.portals.length === 0) return;
  ports.loading.show.call(void 0, '正在生成循环回廊...');
  ports.platform.setTimeout.call(
    void 0,
    () => {
      const renderDistanceLimit = 4999;
      const portalDepthLimit = 9999;
      const queue = [
        {
          x: actor.position.x,
          y: actor.position.y,
          distance: 0,
          depth: 0,
          offsetX: 0,
          offsetY: 0,
          rotation: 0,
          exitPortal: null,
        },
      ];
      const visited = new Set();
      const pendingCells = [];
      let completelyGenerated = true;

      while (queue.length > 0) {
        let { x, y, distance, depth, offsetX, offsetY, rotation, exitPortal } = queue.shift();
        let visitKey = `${x},${y},${offsetX},${offsetY}`;
        if (visited.has(visitKey)) continue;
        if (distance > renderDistanceLimit || depth > portalDepthLimit) {
          completelyGenerated = false;
          continue;
        }
        visited.add(visitKey);

        const cell = ports.world.dungeon[y]?.[x];
        if (!cell) continue;
        pendingCells.push({ cell, offsetX, offsetY, rotation });

        const directions = [
          { dx: 0, dy: -1 },
          { dx: 0, dy: 1 },
          { dx: -1, dy: 0 },
          { dx: 1, dy: 0 },
        ];

        for (const direction of directions) {
          const transformedDirection = ports.rules.portals.rotateVector.call(void 0, direction, rotation);
          const neighborX = x + direction.dx;
          const neighborY = y + direction.dy;
          visitKey = `${neighborX},${neighborY},${offsetX + direction.dx - transformedDirection.dx},${offsetY + direction.dy - transformedDirection.dy}`;
          if (visited.has(visitKey)) continue;

          if (
            neighborX - (offsetX + direction.dx - transformedDirection.dx) >= 0 &&
            neighborX - (offsetX + direction.dx - transformedDirection.dx) < ports.world.dungeonSize &&
            neighborY - (offsetY + direction.dy - transformedDirection.dy) >= 0 &&
            neighborY - (offsetY + direction.dy - transformedDirection.dy) < ports.world.dungeonSize &&
            ports.rules.portals.canMoveAdjacent.call(void 0, x, y, neighborX, neighborY, true)
          ) {
            const neighborCell = ports.world.dungeon[neighborY][neighborX];
            const neighborItem = neighborCell?.关联物品;
            if (neighborItem instanceof ports.types.immersivePortal) {
              if (neighborItem.x === exitPortal?.x && neighborItem.y === exitPortal?.y) continue;
              const targetPortal = ports.rules.portals.findPair.call(void 0, neighborItem);
              if (targetPortal) {
                const exitVector = ports.rules.portals.findExitVector.call(void 0, targetPortal);
                if (exitVector) {
                  const entryVector = { dx: neighborX - x, dy: neighborY - y };
                  const entryAngle = ports.rules.portals.vectorToAngle.call(
                    void 0,
                    entryVector.dx,
                    entryVector.dy,
                  );
                  const exitAngle = ports.rules.portals.vectorToAngle.call(
                    void 0,
                    exitVector.dx,
                    exitVector.dy,
                  );
                  const portalRotation = (exitAngle - entryAngle + 720) % 360;
                  const nextRotation = (720 - (-rotation + portalRotation)) % 360;
                  const displacement = {
                    dx: targetPortal.x - neighborItem.x,
                    dy: targetPortal.y - neighborItem.y,
                  };
                  const rotatedDisplacement = ports.rules.portals.rotateVector.call(void 0, displacement, 0);
                  const nextOffsetX =
                    offsetX + rotatedDisplacement.dx + direction.dx - transformedDirection.dx;
                  const nextOffsetY =
                    offsetY + rotatedDisplacement.dy + direction.dy - transformedDirection.dy;
                  const exitX = targetPortal.x;
                  const exitY = targetPortal.y;
                  queue.push({
                    x: exitX,
                    y: exitY,
                    distance: distance + 2,
                    depth: depth + 1,
                    offsetX: nextOffsetX,
                    offsetY: nextOffsetY,
                    rotation: nextRotation,
                    exitPortal: { x: targetPortal?.x, y: targetPortal?.y },
                  });
                }
              }
            } else {
              queue.push({
                x: neighborX,
                y: neighborY,
                distance: distance + 1,
                depth,
                offsetX: offsetX + direction.dx - transformedDirection.dx,
                offsetY: offsetY + direction.dy - transformedDirection.dy,
                rotation,
                exitPortal,
              });
            }
          }
        }
      }

      pendingCells.forEach(({ cell, offsetX, offsetY, rotation }) => {
        if (offsetX == 0 && offsetY == 0) {
          cell.阻碍视野 = false;
          return;
        } else if (cell.阻碍视野) return;
        let projectedCell = ports.rules.cloning.cloneCell.call(void 0, cell);
        projectedCell.x = cell.x - offsetX;
        projectedCell.y = cell.y - offsetY;
        if (ports.world.dungeon[projectedCell.y][projectedCell.x].阻碍视野) return;
        if (projectedCell.关联物品?.x && projectedCell.关联物品?.y) {
          projectedCell.关联物品.x = projectedCell.x;
          projectedCell.关联物品.y = projectedCell.y;
          if (projectedCell.关联物品 instanceof ports.types.immersivePortal) {
            projectedCell.关联物品 = null;
            if (projectedCell.类型 === ports.cellTypes.item) projectedCell.类型 = null;
          } else if (projectedCell.关联物品 instanceof ports.types.conveyor) {
            projectedCell.关联物品.自定义数据.set(
              '方向',
              ports.rules.portals.rotateDirection.call(
                void 0,
                projectedCell.关联物品.自定义数据.get('方向'),
                rotation,
              ),
            );
          }
        }
        if (projectedCell.关联怪物?.x && projectedCell.关联怪物?.y) {
          projectedCell.关联怪物.x = projectedCell.x;
          projectedCell.关联怪物.y = projectedCell.y;
          ports.world.monsters.push(projectedCell.关联怪物);
        }
        if (projectedCell.是否强制墙壁) {
          const nextWall = ports.rules.portals.rotateWall.call(void 0, projectedCell.墙壁, rotation);
          projectedCell.墙壁 = nextWall;
        }
        projectedCell.阻碍视野 = true;
        if (ports.world.dungeon[projectedCell.y]?.[projectedCell.x])
          ports.world.dungeon[projectedCell.y][projectedCell.x] = projectedCell;
      });
      ports.rules.rooms.generateWalls.call(void 0);
      if (!completelyGenerated)
        ports.rules.notifications.show.call(void 0, '超过追踪上限，回廊生成不完全', '警告');
      ports.loading.hide.call(void 0);
      ports.rules.renderer.draw.call(void 0);
    },
    500,
  );
}
