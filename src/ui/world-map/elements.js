export function getWorldMapElement(id, ports) {
  return ports.getElementById(id);
}

export function createWorldMapElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}
