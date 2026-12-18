export function getRoomCountElement(document) {
  return document.getElementById('roomCount');
}

export function updateRoomCount(ports) {
  ports.getElement().textContent = ports.getVisitedRooms().size;
}
