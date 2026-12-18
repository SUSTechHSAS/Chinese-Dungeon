/** Enable the local developer console through an explicit actor and collection port. */
export function enableDeveloperMode(actor, ports) {
  const collectItem = ports.effects.getCollectItem(actor);
  collectItem(new ports.types.调试工具({}), true, actor);
  ports.developerMode = true;
}
